import { lastValueFrom } from "rxjs";
import { apiKeys$ } from "../connections/connections.component";
import "./editor.component.css";
import { evalGemini$ } from "./generative-eval";

export interface ParsedLine {
  lhs: string;
  rhs: string;
  inputs: string[];
  operator: string;
  multiple: boolean;
}

const OPERATOR = "=>";
const INPUT_REGEX = /\[(.*?)\]/g;

let editor: HTMLTextAreaElement;

export function useEditor() {
  editor = document.getElementById("code-editor") as HTMLTextAreaElement;
  if (!editor) {
    throw new Error("Editor element (id='code-editor') not found.");
  }
  editor.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();

      const lineIndex = getCurrentLineIndex();
      runProgram(lineIndex);
    }
  });

  editor.textContent = `
[apple] + [water] => []
  `.trim();
}

export interface ComputeProps {
  inputs: string[];
  line: ParsedLine;
}
async function compute({ inputs, line }: ComputeProps): Promise<string[]> {
  const apiKey = apiKeys$.value;
  const result$ = evalGemini$({
    arguments: inputs,
    context: `\`${line.lhs} ${line.operator ? `=${line.operator}=>` : "=>"}\` ${line.rhs}`,
    multiple: line.multiple,
    apiKey: apiKey.gemini || "",
  });

  return lastValueFrom(result$);
}

function parseLine(lineText: string): ParsedLine | null {
  const arrowIndex = lineText.lastIndexOf("=>");
  if (arrowIndex === -1) {
    return null;
  }

  const rhs = lineText.substring(arrowIndex + 2).trim();
  const beforeArrow = lineText.substring(0, arrowIndex);
  const equalIndex = beforeArrow.lastIndexOf("=");

  let lhs: string;
  let operator: string;
  if (equalIndex !== -1) {
    lhs = beforeArrow.substring(0, equalIndex).trim();
    operator = beforeArrow.substring(equalIndex + 1).trim();
  } else {
    lhs = beforeArrow.trim();
    operator = "";
  }

  const inputs: string[] = [];
  let match: RegExpExecArray | null;

  INPUT_REGEX.lastIndex = 0;

  while ((match = INPUT_REGEX.exec(lhs)) !== null) {
    inputs.push(match[1]);
  }

  return { lhs, rhs, inputs, operator, multiple: rhs === "[...]" };
}

async function runProgram(lineIndex: number): Promise<void> {
  const lines = editor.value.split("\n");
  const currentLine = lines[lineIndex];

  const parsed = parseLine(currentLine);

  if (!parsed || !currentLine.includes(OPERATOR)) {
    return;
  }

  const result = await compute({ inputs: parsed.inputs, line: parsed });

  const newOutput = result.map((r) => `[${r}]`).join(" ");

  const newLine = parsed.operator ? `${parsed.lhs} =${parsed.operator}=> ${newOutput}` : `${parsed.lhs} => ${newOutput}`;

  lines[lineIndex] = newLine;

  const originalSelectionStart = editor.selectionStart;
  const originalSelectionEnd = editor.selectionEnd;

  editor.value = lines.join("\n");

  editor.selectionStart = originalSelectionStart;
  editor.selectionEnd = originalSelectionEnd;
}

function getCurrentLineIndex(): number {
  const text = editor.value;
  const cursorPosition = editor.selectionStart;

  const textBeforeCursor = text.substring(0, cursorPosition);
  return (textBeforeCursor.match(/\n/g) || []).length;
}
