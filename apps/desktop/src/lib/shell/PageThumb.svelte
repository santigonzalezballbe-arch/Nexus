<script lang="ts">
  interface Props {
    /** A whole page, that shows in small and does nothing. */
    html: string;
    /** Width that the page thinks it has, in pixels. */
    width: number;
    /** Height of what is shown, times its width. */
    ratio: number;
  }
  let { html, width, ratio }: Props = $props();
  let shown = $state(0);
</script>

<div bind:clientWidth={shown} style:aspect-ratio="1 / {ratio}">
  <!-- Without permission to run scripts. It has the origin of the app to load its fonts. -->
  <iframe
    title="Vista previa"
    sandbox="allow-same-origin"
    loading="lazy"
    tabindex="-1"
    aria-hidden="true"
    srcdoc={html}
    style:width="{width}px"
    style:height="{width * ratio}px"
    style:transform="scale({shown / width})"
  ></iframe>
</div>

<style>
  div {
    position: relative;
    width: 100%;
    overflow: hidden;
  }
  iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    background: #fff;
    transform-origin: 0 0;
    pointer-events: none;
  }
</style>
