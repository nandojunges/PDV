import React from "react";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { usarHttpAndroid,painelPDV } from "../hub/conexao.js";
import ReactDOM from "react-dom/client";
import Acesso from "./components/Acesso.jsx";
import {sessaoAtual,chaveSessao,concluirSaidas} from "./services/conta.js";
import { preloadProductIcons } from "./components/ProductIcon";
import "./styles/base.css";
import "./styles/pos.css";

if(Capacitor.getPlatform() === "android") usarHttpAndroid(CapacitorHttp);

// Reconcile the server in the background. Local startup never awaits the network.
function reconectar(){
  if(navigator.onLine===false)return;
  concluirSaidas(painelPDV).catch(()=>{});
  if(sessaoAtual?.sessao&&!sessaoAtual.reciboSaida)painelPDV('lista',{}).catch(()=>{});
}
reconectar();
window.addEventListener('online',reconectar);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconectar()});

function shouldUseLowPerformanceMode() {
  if (typeof window === "undefined") return false;
  const ua = navigator?.userAgent || "";
  const isAndroid = /Android/i.test(ua);
  const isTouch = navigator?.maxTouchPoints > 0;
  const smallScreen = window.innerWidth <= 900;
  const lowMemory = typeof navigator?.deviceMemory === "number" && navigator.deviceMemory <= 4;
  const fewCores = typeof navigator?.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4;
  return (isAndroid && smallScreen) || (isTouch && smallScreen && lowMemory) || lowMemory || fewCores;
}

if (shouldUseLowPerformanceMode()) {
  document.documentElement.classList.add("low-performance");
  document.body.classList.add("low-performance");
}

const root=ReactDOM.createRoot(document.getElementById("root"));
window.addEventListener('storage',e=>{if(e.key===chaveSessao||e.key===null)location.reload()});
if(sessaoAtual?.conta?.id && sessaoAtual.sessao){
  import("./app/App.jsx").then(({default:App})=>root.render(<React.StrictMode><App/></React.StrictMode>));
}else{
  root.render(<Acesso/>);
}

// Do not compete with first paint or block the first interaction.
if (typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(preloadProductIcons, { timeout: 1500 });
} else {
  window.setTimeout(preloadProductIcons, 400);
}
