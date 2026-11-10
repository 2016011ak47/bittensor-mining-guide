import "./styles.css";
import { AppShell } from "./app/AppShell";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app root");
new AppShell(root);
