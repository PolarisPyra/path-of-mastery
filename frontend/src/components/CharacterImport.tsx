"use client";

import { useEffect, useRef, useState } from "react";
import { UserCircleIcon, XIcon } from "@phosphor-icons/react";
import { importPoB2Build, type MobalyticsBuild } from "@/lib/api";

type Character = {name: string; level: number; class: string; league: string};

async function profile(path: string, method = "GET") {
  const response = await fetch("/api/profile/" + path, { method, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || "Profile unavailable.");
  return data;
}

export default function CharacterImport({ onImport }: {onImport: (build: MobalyticsBuild) => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<{configured: boolean; connected: boolean}>();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : "Import failed."); }
    finally { setBusy(false); }
  }

  function open() {
    dialog.current?.showModal();
    void run(async () => {
      const state = await profile("status");
      setStatus(state);
      setCharacters([]);
      setName("");
      if (state.connected) {
        const list: Character[] = await profile("characters");
        setCharacters(list);
        setName(list[0]?.name || "");
      }
    });
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).get("profile") === "connected") {
      history.replaceState(null, "", "/");
      open();
    }
  }, []);

  function finish(build: MobalyticsBuild) {
    onImport(build);
    dialog.current?.close();
  }

  async function fromFile(file: File) {
    if (file.size > 5000000) throw new Error("Select a PoB2 XML under 5 MB.");
    const compressed = file.stream().pipeThrough(new CompressionStream("deflate"));
    const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
    if (bytes.length > 112500) throw new Error("File too large for code import. Use Refresh PoB2.");
    const code = btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""))
      .replaceAll("+", "-").replaceAll("/", "_");
    finish(await importPoB2Build(code));
  }

  const button = "rounded-md bg-[#202024] px-3 py-2 font-medium text-white hover:brightness-110 disabled:opacity-50";
  return <>
    <button type="button" onClick={open} title="Character Import" className="flex items-center gap-1.5 rounded-md bg-[#202024] px-3 py-1.5 text-xs font-medium text-white">
      <UserCircleIcon size={20}/><span className="hidden lg:inline">Character</span>
    </button>
    <dialog ref={dialog} className="m-auto w-[min(450px,94vw)] rounded-lg border border-[#2c2c32] bg-[#111113] p-5 text-sm text-white backdrop:bg-black/70">
      <header className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-medium">Character Import</h2>
        <button aria-label="Close" onClick={() => dialog.current?.close()}><XIcon size={20}/></button>
      </header>
      <fieldset disabled={busy} className="space-y-4">
        {status?.connected ? <>
          <div className="flex items-center justify-between">
            <span className="text-emerald-300">Path of Exile connected</span>
            <button onClick={() => run(async () => {
              await profile("disconnect","POST");
              setCharacters([]); setStatus({...status, connected:false});
            })}>Disconnect</button>
          </div>
          {characters.length ? <>
            <select aria-label="Character" className="w-full rounded bg-[#151521] p-3" value={name} onChange={e => setName(e.target.value)}>
              {characters.map(c => <option key={c.name} value={c.name}>{c.name} - Lv {c.level} {c.class} ({c.league})</option>)}
            </select>
            <button className={button} onClick={() => run(async () => finish(await profile("import?name="+encodeURIComponent(name),"POST")))}>Import into new session</button>
          </> : !busy && !error && <p>No PoE 2 characters found.</p>}
        </> : status && <>
          <p className="text-[#cdced9]">Read your PoE 2 characters and equipment. Imported builds stay in your local sessions after disconnecting.</p>
          <button disabled={!status.configured} className="rounded-md bg-[#ffffff] px-3 py-2 font-medium text-black disabled:opacity-50"
            onClick={() => run(async () => location.assign((await profile("connect","POST")).url))}>Authorize with Path of Exile</button>
          {!status.configured && <p className="text-xs leading-5 text-[#cdced9]">Direct sign-in needs a registered GGG public client. Set POE_OAUTH_CLIENT_ID and POE_OAUTH_CONTACT in backend/.env and restart the server. Callback URL <code className="break-all">{location.origin}/api/profile/callback</code></p>}
        </>}
        <div className="space-y-2 border-t border-[#2c2c32] pt-4">
          <h3 className="font-medium">From Path of Building 2</h3>
          <p className="text-[#cdced9]">Import your profile character in PoB2, save the build, then choose its XML file here.</p>
          <input aria-label="PoB2 character XML" className="max-w-full file:mr-3 file:rounded file:border-0 file:bg-[#202024] file:px-3 file:py-2 file:text-white" type="file" accept=".xml" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void run(() => fromFile(file));
          }}/>
        </div>
      </fieldset>
      {busy && <p role="status" className="mt-3">Loading...</p>}
      {error && <p role="alert" className="mt-3 text-red-300">{error}</p>}
    </dialog>
  </>;
}
