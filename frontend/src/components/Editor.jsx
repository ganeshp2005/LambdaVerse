import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/python/register.js";
import Worker from "monaco-editor/editor/editor.worker?worker";
self.MonacoEnvironment = { getWorker: () => new Worker() };
export default function Editor({ value, readOnly, onChange }) {
  const ref = useRef();
  const instance = useRef();
  const changed = useRef();
  changed.current = onChange;
  useEffect(() => {
    const editor = monaco.editor.create(ref.current, {
      value,
      language: "python",
      readOnly,
      ariaLabel: "Python function code",
      automaticLayout: true,
      minimap: { enabled: false },
      wordWrap: "on",
      fontFamily: "JetBrains Mono",
      fontSize: 13,
      lineNumbersMinChars: 2,
      scrollBeyondLastLine: false,
    });
    instance.current = editor;
    const listener = editor.onDidChangeModelContent(() =>
      changed.current(editor.getValue()),
    );
    return () => {
      listener.dispose();
      editor.getModel()?.dispose();
      editor.dispose();
    };
  }, []);
  useEffect(() => {
    const editor = instance.current;
    editor.updateOptions({ readOnly });
    if (editor.getValue() !== value) editor.setValue(value);
  }, [value, readOnly]);
  return <div ref={ref} className="editor" />;
}
