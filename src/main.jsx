import React from "react";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { usarHttpAndroid } from "../hub/conexao.js";
import ReactDOM from "react-dom/client";
import App from "./app/App.jsx";
import { preloadProductIcons } from "./components/ProductIcon";
import "./styles/base.css";
import "./styles/pos.css";

if(Capacitor.getPlatform() === "android") usarHttpAndroid(CapacitorHttp);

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

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Do not compete with first paint or block the first interaction.
if (typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(preloadProductIcons, { timeout: 1500 });
} else {
  window.setTimeout(preloadProductIcons, 400);
}
