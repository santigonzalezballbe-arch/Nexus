<script lang="ts">
  import { untrack } from "svelte";
  import { cellBoxes, HEIGHT, hex, isLine, LINE_HEIGHT, lineColor, outline, PADDING, WIDTH, type Box, type Slide, type ThemeId } from "./deck";

  interface Props {
    slide: Slide;
    theme: ThemeId;
    /** Width on screen. The height follows. */
    width: number;
    /** Element whose text is being typed. */
    editing?: string | null;
    onedit?: (text: string) => void;
    placeholders?: boolean;
    /** For the cells of the table being edited. */
    oncell?: (row: number, col: number, text: string) => void;
    oncellfocus?: (row: number, col: number) => void;
  }
  let { slide, theme, width, editing = null, onedit, placeholders = false, oncell, oncellfocus }: Props = $props();

  /** Svelte does not own the text while it is edited, so the caret stays in place. */
  const editable = (text: () => string) => (node: HTMLElement) => {
    node.innerText = untrack(text);
    node.focus();
    getSelection()?.selectAllChildren(node);
  };
  /** Same, for a cell. The first one gets the focus. */
  const editableCell = (text: () => string, first: boolean) => (node: HTMLElement) => {
    node.innerText = untrack(text);
    if (first) node.focus();
  };
  const vertical = { top: "flex-start", middle: "center", bottom: "flex-end" };
  const stroke = (e: Box) => e.stroke ?? (isLine(e) ? "text" : null);
</script>

<div class="slide" style:width="{width}px" style:height="{(width * HEIGHT) / WIDTH}px">
  <div class="stage" style:transform="scale({width / WIDTH})" style:background={hex(slide.background, theme)}>
    {#each slide.elements as e (e.id)}
      <div
        class="element"
        data-id={e.id}
        style:left="{e.x}px"
        style:top="{e.y}px"
        style:width="{e.w}px"
        style:height="{e.h}px"
      >
        {#if e.type === "image"}
          <img src={e.src} alt={e.alt} draggable="false" />
        {:else if e.type === "table"}
          {const cols = $derived(e.cells[0].length)}
          <div class="table" role="table" style:background={lineColor(e, slide.background, theme)}>
            {#each cellBoxes(e, slide.background, theme) as cell, i (cell.id)}
              <div
                class="cell"
                role="cell"
                style:left="{cell.x - e.x}px"
                style:top="{cell.y - e.y}px"
                style:width="{cell.w + 0.5}px"
                style:height="{cell.h}px"
                style:padding="0 {PADDING}px"
                style:background={cell.fill}
                style:font-size="{cell.size}px"
                style:line-height={LINE_HEIGHT}
                style:font-weight={cell.bold ? 680 : 400}
                style:text-align={cell.align}
                style:color={hex(cell.color, theme)}
              >
                {#if editing === e.id}
                  <div
                    class="input"
                    contenteditable="plaintext-only"
                    role="textbox"
                    tabindex="0"
                    aria-multiline="true"
                    aria-label="Celda {Math.floor(i / cols) + 1}, {(i % cols) + 1}"
                    onfocus={() => oncellfocus?.(Math.floor(i / cols), i % cols)}
                    oninput={(event) => oncell?.(Math.floor(i / cols), i % cols, event.currentTarget.innerText.replace(/\n$/, ""))}
                    {@attach editableCell(() => cell.text, i === 0)}
                  ></div>
                {:else}<p>{cell.text}</p>{/if}
              </div>
            {/each}
          </div>
        {:else}
          {#if e.shape !== "none"}
            {const line = $derived(stroke(e))}
            <svg aria-hidden="true">
              <path
                d={outline(e)}
                fill={e.fill && !isLine(e) ? hex(e.fill, theme) : "none"}
                stroke={line ? hex(line, theme) : "none"}
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              {#if isLine(e)}<path class="hit" d={outline(e)} />{/if}
            </svg>
          {/if}
          <div
            class="text"
            style:justify-content={vertical[e.valign]}
            style:padding="{PADDING}px"
            style:font-size="{e.size}px"
            style:line-height={LINE_HEIGHT}
            style:font-weight={e.bold ? 680 : 400}
            style:font-style={e.italic ? "italic" : "normal"}
            style:text-decoration={e.underline ? "underline" : undefined}
            style:text-align={e.align}
            style:color={hex(e.color, theme)}
          >
            {#if editing === e.id}
              <div
                class="input"
                contenteditable="plaintext-only"
                role="textbox"
                tabindex="0"
                aria-multiline="true"
                aria-label="Texto"
                style:padding-left={e.bullets ? "1em" : null}
                oninput={(event) => onedit?.(event.currentTarget.innerText.replace(/\n$/, ""))}
                {@attach editable(() => e.text)}
              ></div>
            {:else if e.text}
              {#each e.text.split("\n") as line, i (i)}
                <p class={{ bullet: e.bullets && line }}>{line || "\u200b"}</p>
              {/each}
            {:else if placeholders && e.placeholder}
              <p class="placeholder">{e.placeholder}</p>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .slide {
    position: relative;
    overflow: hidden;
  }
  .stage {
    position: absolute;
    top: 0;
    left: 0;
    width: 960px;
    height: 540px;
    transform-origin: 0 0;
    overflow: hidden;
  }
  .element {
    position: absolute;
  }
  img,
  svg {
    position: absolute;
    display: block;
    width: 100%;
    height: 100%;
  }
  svg {
    /* Horizontal and vertical lines have no size of their own, and an empty svg is not drawn. */
    min-width: 1px;
    min-height: 1px;
    overflow: visible;
  }
  .hit {
    fill: none;
    stroke: transparent;
    stroke-width: 18;
  }
  .text {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    letter-spacing: 0;
  }
  p,
  .input {
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }
  .table {
    position: relative;
    height: 100%;
  }
  .cell {
    position: absolute;
    display: flex;
    flex-direction: column;
    justify-content: center;
    letter-spacing: 0;
    overflow: hidden;
  }
  .cell .input {
    min-height: 1.25em;
  }
  .bullet {
    position: relative;
    padding-left: 1em;
  }
  .bullet::before {
    position: absolute;
    margin-left: -0.8em;
    content: "•";
  }
  .placeholder {
    opacity: 0.4;
  }
  .input {
    outline: none;
    cursor: text;
    user-select: text;
    -webkit-user-select: text;
  }
</style>
