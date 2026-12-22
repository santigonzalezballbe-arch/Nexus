<script lang="ts">
  import { ink, isList, LINE_HEIGHT, listLayout, room, ROW, sizeOf, type Item, type Link } from "./diagram";

  interface Props {
    /** What is being written in. */
    value: Item | Link;
    /** Corner of the shape, or middle of the link, on the screen. */
    at: [x: number, y: number];
    zoom: number;
    onchange: (values: Partial<Item & Link>) => void;
    onclose: () => void;
  }
  let { value, at, zoom, onchange, onclose }: Props = $props();

  const item = $derived("kind" in value ? value : null);
  const list = $derived(item && isList(item) ? listLayout(item) : null);
  const space = $derived(item && room(item));
  const labels = $derived(item?.kind === "class" ? (item.sections!.length > 1 ? ["Atributos", "Métodos"] : ["Valores"]) : ["Columnas"]);
  const hints = $derived(item?.kind === "class" ? (item.sections!.length > 1 ? ["- atributo: String", "+ metodo(): void"] : ["VALOR"]) : ["PK id: int"]);

  /** Focuses the first field, with its text selected to replace it. */
  const first = (node: HTMLTextAreaElement) => {
    node.focus({ preventScroll: true });
    node.select();
  };
  const grow = (node: HTMLTextAreaElement) => {
    node.style.height = "0";
    node.style.height = `${node.scrollHeight}px`;
  };
  function onkeydown(e: KeyboardEvent, single: boolean) {
    e.stopPropagation();
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey || (single && !e.shiftKey)))) {
      e.preventDefault();
      onclose();
    }
  }
</script>

<div
  class={["writing", !item && "middle"]}
  style:left="{at[0]}px"
  style:top="{at[1]}px"
  style:width="{item ? item.w : 160}px"
  style:height="{item?.h ?? 30}px"
  style:scale={zoom}
  style:translate={item ? undefined : "-50% -50%"}
  onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && document.hasFocus() && onclose()}
>
  {#if item && list}
    <textarea
      class="name"
      aria-label="Nombre"
      rows="1"
      style:top="{list.head - 33}px"
      style:color={ink(item)}
      value={item.text}
      {@attach first}
      oninput={(e) => onchange({ text: e.currentTarget.value.replaceAll("\n", "") })}
      onkeydown={(e) => {
        // Goes on to the lists, like a form.
        if (e.key === "Enter" && !e.ctrlKey) {
          e.preventDefault();
          e.stopPropagation();
          (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
        } else onkeydown(e, true);
      }}
    ></textarea>
    {#each list.sections as { y, h }, i (i)}
      <textarea
        class="list"
        aria-label={labels[i]}
        placeholder={hints[i]}
        style:top="{y + 6}px"
        style:height="{h - 6}px"
        style:line-height="{ROW}px"
        value={item.sections![i]}
        oninput={(e) => onchange({ sections: item.sections!.with(i, e.currentTarget.value) })}
        onkeydown={(e) => onkeydown(e, false)}
      ></textarea>
    {/each}
  {:else if item && space}
    <div class={["box", item.kind === "frame" && "start"]} style:left="{space.x}px" style:top="{space.y}px" style:width="{space.w}px" style:min-height="{space.h}px">
      <textarea
        aria-label="Texto"
        rows="1"
        style:font-size="{sizeOf(item)}px"
        style:font-weight={item.bold ? 650 : undefined}
        style:line-height={LINE_HEIGHT}
        style:color={ink(item)}
        value={item.text}
        {@attach (node) => {
          first(node);
          grow(node);
        }}
        oninput={(e) => {
          grow(e.currentTarget);
          onchange({ text: e.currentTarget.value });
        }}
        onkeydown={(e) => onkeydown(e, true)}
      ></textarea>
    </div>
  {:else}
    <input
      aria-label="Texto de la línea"
      value={value.text}
      {@attach (node: HTMLInputElement) => {
        node.focus({ preventScroll: true });
        node.select();
      }}
      oninput={(e) => onchange({ text: e.currentTarget.value })}
      onkeydown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" || e.key === "Escape") onclose();
      }}
    />
  {/if}
</div>

<style>
  .writing {
    position: absolute;
    transform-origin: 0 0;
    user-select: text;
  }
  .middle {
    transform-origin: 50% 50%;
  }
  textarea,
  input {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: none;
    font-family: "Inter Variable", sans-serif;
    font-size: 14px;
    text-align: center;
    color: inherit;
    resize: none;
    overflow: hidden;
    outline: none;
  }
  input {
    height: 28px;
    border: 1px solid #6d4bc3;
    background: #fff;
    font-size: 13px;
  }
  .box {
    position: absolute;
    display: flex;
    align-items: center;
  }
  .start {
    align-items: start;
  }
  .start textarea {
    text-align: left;
  }
  .name,
  .list {
    position: absolute;
    left: 0;
  }
  .name {
    height: 32px;
    line-height: 32px;
    font-weight: 650;
  }
  .list {
    padding: 0 11px;
    font-size: 13px;
    text-align: left;
    white-space: pre;
  }
  .list:focus {
    background: rgb(109 75 195 / 0.08);
  }
</style>
