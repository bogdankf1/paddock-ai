import { useEffect } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Track } from "./components/Track";
import { PromptBar } from "./components/PromptBar";
import { DebugPanel } from "./components/DebugPanel";
import { AgentList } from "./components/AgentList";
import { Transcript } from "./components/Transcript";
import { Weather } from "./components/Weather";
import { ensureWired } from "./state/claudeStore";
import "./App.css";

function App() {
  useEffect(() => {
    ensureWired();
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-200">
      <Track />
      <Weather />
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-neutral-500">
        <span>Paddock AI</span>
        <span aria-hidden className="text-neutral-700">·</span>
        <a
          href="https://built-by-bohdan.com"
          onClick={(e) => {
            e.preventDefault();
            void openUrl("https://built-by-bohdan.com");
          }}
          className="pointer-events-auto cursor-pointer text-neutral-500 transition-colors hover:text-neutral-300"
        >
          Built by Bohdan
        </a>
      </div>
      <AgentList />
      <Transcript />
      <DebugPanel />
      <PromptBar />
    </main>
  );
}

export default App;
