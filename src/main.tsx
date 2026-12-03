
  import { createRoot } from "react-dom/client";
  import App from "./App";
  import "./index.css";
  import { iniciarRedirecionamento } from "./home-redirect";
  import { CHAVES, lerJSON } from "./lib/armazenamento";

  // Aplica o tema salvo antes da primeira renderização (evita flash claro).
  const preferencias = lerJSON<{ temaEscuro?: boolean }>(CHAVES.tema, {});
  document.documentElement.classList.toggle("dark", Boolean(preferencias.temaEscuro));
  document.documentElement.style.colorScheme = preferencias.temaEscuro ? "dark" : "light";

  iniciarRedirecionamento();

  createRoot(document.getElementById("root")!).render(<App />);
  
