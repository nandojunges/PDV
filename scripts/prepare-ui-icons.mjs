import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.platform === "win32") {
  const script = fileURLToPath(new URL("./prepare-ui-icons.ps1", import.meta.url));
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script], { stdio: "inherit" });
  if (result.error || result.status !== 0) {
    console.error("Could not prepare UI icons:", result.error || result.status);
    process.exit(1);
  }
} else {
  console.log("UI icon generation is available on Windows; original icons remain the fallback.");
}
