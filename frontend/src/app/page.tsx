"use client";

import { IconContext } from "@phosphor-icons/react";
import ChatInterface from "@/components/ChatInterface";

export default function HomePage() {
  return (
    <IconContext.Provider value={{ weight: "bold" }}>
      <ChatInterface />
    </IconContext.Provider>
  );
}
