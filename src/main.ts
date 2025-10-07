import { html, render } from "lit-html";
import { ConnectionsComponent } from "./features/connections/connections.component";
import { useEditor } from "./features/editor/editor.component";
import { createComponent } from "./sdk/create-component";
import "./style.css";

const App = createComponent(() => {
  return html`
    <textarea id="code-editor" spellcheck="false"> </textarea>
    <dialog class="connection-form" id="connection-dialog">
      <div class="connections-dialog-body">
        ${ConnectionsComponent()}
        <form method="dialog">
          <button>Close</button>
        </form>
      </div>
    </dialog>
    <footer>
      <button commandfor="connection-dialog" command="show-modal">Setup</button>
    </footer>
  `;
});

render(App(), document.getElementById("app")!);

useEditor();
