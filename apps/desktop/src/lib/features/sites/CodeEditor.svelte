<script lang="ts">
  import { css } from "@codemirror/lang-css";
  import { html } from "@codemirror/lang-html";
  import { oneDark } from "@codemirror/theme-one-dark";
  import { basicSetup, EditorView } from "codemirror";
  import { onMount } from "svelte";
  import { theme } from "$lib/theme.svelte";

  interface Props {
    language: "html" | "css";
    value: string;
    onchange: (value: string) => void;
  }
  let { language, value, onchange }: Props = $props();
  let element: HTMLDivElement;
  let view: EditorView | undefined;

  const dark = () =>
    theme.current === "dark" || (theme.current === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

  onMount(() => {
    view = new EditorView({
      parent: element,
      doc: value,
      extensions: [
        basicSetup,
        EditorView.lineWrapping,
        language === "css" ? css() : html(),
        dark() ? oneDark : [],
        EditorView.contentAttributes.of({ "aria-label": "Código" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onchange(update.state.doc.toString());
        }),
      ],
    });
    view.focus();
    return () => view?.destroy();
  });

  // Changes from outside, such as undo from the toolbar.
  $effect(() => {
    if (view && view.state.doc.toString() !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  });
</script>

<div bind:this={element}></div>

<style>
  div {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    user-select: text;
    -webkit-user-select: text;
  }
  div :global(.cm-editor) {
    height: 100%;
    font-size: 13px;
  }
  div :global(.cm-focused) {
    outline: none;
  }
</style>
