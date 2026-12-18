"""Loopback-only PoE 2 public client. Tokens stay in process memory."""

import base64
import hashlib
import secrets
import time
from urllib.parse import quote, urlencode

import httpx
from dotenv import dotenv_values
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import RedirectResponse

from app.passive_tree import get_passive_tree

router = APIRouter(prefix="/api/profile")
config = dotenv_values(".env")
CLIENT = config.get("POE_OAUTH_CLIENT_ID")
CONTACT = config.get("POE_OAUTH_CONTACT")
COOKIE = "poa_profile"
sessions = {}
AUTH = "https://www.pathofexile.com/oauth/"
API = "https://api.pathofexile.com/character/poe2"


def origin(request):
    base = f"http://127.0.0.1:{request.scope['server'][1]}"
    if (
        str(request.base_url).rstrip("/") != base
        or request.headers.get("origin", base) != base
    ):
        raise HTTPException(403, "Open the app on 127.0.0.1 to connect your profile.")
    return base


def current(request):
    origin(request)
    for key, value in list(sessions.items()):
        if value["expires"] <= time.monotonic():
            sessions.pop(key, None)
    return sessions.get(request.cookies.get(COOKIE), {})


@router.get("/status")
def status(request: Request):
    return dict(
        configured=bool(CLIENT and CONTACT), connected="token" in current(request)
    )


@router.post("/connect")
async def connect(request: Request, response: Response):
    base = origin(request)
    if not CLIENT or not CONTACT:
        raise HTTPException(503, "An approved public OAuth application is required.")
    current(request)
    sessions.pop(request.cookies.get(COOKIE), None)
    key, state, verifier = (secrets.token_urlsafe(48) for _ in range(3))
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    redirect = base + "/api/profile/callback"
    sessions[key] = dict(
        state=state,
        verifier=verifier,
        redirect=redirect,
        expires=time.monotonic() + 600,
    )
    response.set_cookie(COOKIE, key, httponly=True, samesite="lax", path="/api/profile")
    return {
        "url": AUTH
        + "authorize?"
        + urlencode(
            dict(
                client_id=CLIENT,
                response_type="code",
                scope="account:characters",
                redirect_uri=redirect,
                state=state,
                code_challenge=challenge,
                code_challenge_method="S256",
            )
        )
    }


async def call(url, token=None, data=None):
    headers = {"User-Agent": f"OAuth {CLIENT}/1.0 (contact: {CONTACT})"}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            result = await client.request(
                "POST" if data else "GET", url, headers=headers, data=data
            )
            if result.status_code == 429:
                raise HTTPException(429, "Rate limit reached. Wait before retrying.")
            if result.status_code in (401, 403):
                raise HTTPException(
                    401, "Access denied. Reconnect your Path of Exile account."
                )
            result.raise_for_status()
            return result.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(
            502, "Path of Exile request failed. Try again later."
        ) from None


@router.get("/callback")
async def callback(request: Request, state: str = "", code: str = ""):
    session = current(request)
    if not code or not state or session.get("state") != state:
        raise HTTPException(
            400, "Authorization cancelled or expired. Return to Character Import."
        )
    session.pop("state")
    data = await call(
        AUTH + "token",
        data=dict(
            client_id=CLIENT,
            grant_type="authorization_code",
            code=code,
            redirect_uri=session["redirect"],
            code_verifier=session.pop("verifier"),
        ),
    )
    if not data.get("access_token"):
        raise HTTPException(502, "Authorization failed.")
    session.update(
        token=data["access_token"],
        expires=time.monotonic() + min(28800, int(data["expires_in"])),
    )
    return RedirectResponse(
        "/?profile=connected", headers={"Referrer-Policy": "no-referrer"}
    )


@router.post("/disconnect")
async def disconnect(request: Request, response: Response):
    origin(request)
    sessions.pop(request.cookies.get(COOKIE), None)
    response.delete_cookie(COOKIE, path="/api/profile")
    return {"connected": False}


async def fetch(request, name=None):
    session = current(request)
    if "token" not in session:
        raise HTTPException(401, "Connect your account first.")
    if name is not None and name not in session.get("names", []):
        raise HTTPException(400, "Choose a listed character.")
    try:
        return await call(
            API + ("/" + quote(name, safe="") if name else ""), session["token"]
        )
    except HTTPException as exc:
        if exc.status_code == 401:
            session.clear()
            session["expires"] = 0
        raise


@router.get("/characters")
async def characters(request: Request):
    rows = (await fetch(request))["characters"]
    current(request)["names"] = [row["name"] for row in rows]
    return [
        {k: row.get(k) for k in ("name", "class", "level", "league")} for row in rows
    ]


SLOTS = {
    "Weapon": "mainHand",
    "Offhand": "offHand",
    "Helm": "helmet",
    "BodyArmour": "body",
    "Ring": "leftRing",
    "Ring2": "rightRing",
    "Amulet": "amulet",
    "Belt": "belt",
    "Gloves": "gloves",
    "Boots": "boots",
}


def convert(c):
    items = []
    for gear in c.get("equipment") or []:
        key = gear.get("inventoryId", "")
        slot = SLOTS.get(key)
        if key in ("Flask", "Charm"):
            slot = key.lower() + str(gear.get("x", 0) + 1)
        if not slot:
            continue
        rarity = gear.get("rarity") or {1: "Magic", 2: "Rare", 3: "Unique"}.get(
            gear.get("frameType"), "Normal"
        )
        items.append(
            dict(
                slot=slot,
                slot_label=key,
                name=gear.get("name") or gear["typeLine"],
                item_class=gear.get("baseType") or gear["typeLine"],
                slug="",
                rarity=rarity,
                is_unique=rarity == "Unique",
                icon_url=gear.get("icon", ""),
                stats=[
                    p["name"] + " " + ", ".join(str(v[0]) for v in p.get("values", []))
                    for p in gear.get("properties", [])
                ],
                modifiers=[
                    m
                    for group in (
                        "implicitMods",
                        "explicitMods",
                        "runeMods",
                        "enchantMods",
                        "craftedMods",
                    )
                    for m in gear.get(group) or []
                ],
                runes=[],
            )
        )
    skills = [
        dict(
            name=g["typeLine"],
            icon_url=g.get("icon", ""),
            gem_icon_url=g.get("icon", ""),
            supports=[
                dict(name=s["typeLine"], icon_url=s.get("icon", ""))
                for s in g.get("socketedItems") or []
            ],
        )
        for g in c.get("skills") or []
    ]
    ids = [str(n) for n in (c.get("passives") or {}).get("hashes", [])]
    tree = get_passive_tree()

    def nodes(flag):
        return [
            dict(id=i, name=n["name"], stats=n.get("stats", []))
            for i in ids
            if (n := tree.nodes.get(i)) and n.get(flag)
        ]

    passive = dict(
        selected_ids=ids,
        total_selected=len(ids),
        keystones=nodes("isKeystone"),
        notables=nodes("isNotable"),
    )
    return dict(
        title=f"{c['name']} - Lv {c['level']} {c['class']}",
        class_name=c["class"],
        level=c["level"],
        url="https://www.pathofexile.com/my-account#" + quote(c["name"], safe=""),
        author=c["name"],
        tags=[c.get("league", ""), c["class"]],
        guide_notes="PoE 2 profile snapshot",
        variants=[
            dict(
                id="profile",
                title="My Character",
                items=items,
                skills=skills,
                passives=passive,
            )
        ],
    )
