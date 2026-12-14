<!--
  Shows one of the admin's components on a site's page, in a shadow root with
  Sailor's own stylesheet: it looks the way it does in the admin on any site,
  and neither the site's styles nor ours cross over.
-->
<script lang="ts" module>
  import sailorCss from 'sailorcms/styles/sailor.css?inline';

  // WORKAROUND (Vite 8.4 + rolldown 1.4, found 14 Dec 2026): read once through a
  // call. Vite writes the font URLs into this string after minifying, as
  // `"…" + new URL(…).href + "…"`; where the minifier has copied the string in
  // front of a method call, `.match()` applies to the last piece only and the
  // page crashes. Once upstream fixes it, use `sailorCss` directly again. Check:
  // a relative-base Vite build of `css.match(...)` on an `?inline` CSS import
  // with a font url() must keep the whole string as the receiver.
  const css = String(sailorCss);

  // Variables the theme sets on the page root are set on the shadow root, and
  // fonts are declared on the page: a shadow root's `@font-face` rules load nothing
  const FONT_FACE = /@font-face\s*{[^}]*}/g;
  const fontCss = (css.match(FONT_FACE) ?? []).join('\n');

  // A shadow root ignores `@property`, which Tailwind registers its own
  // variables with (`--tw-border-style: solid` and the like): without them
  // borders, shadows and transforms come out blank. Each element gets the
  // defaults instead, in the layer Tailwind keeps for this, below its utilities
  const PROPERTY = /@property\s+(--[\w-]+)\s*{([^}]*)}/g;
  const defaults = [...css.matchAll(PROPERTY)]
    .map(
      ([, name, body]) =>
        `${name}: ${/initial-value:\s*([^;]+)/.exec(body)?.[1].trim() ?? 'initial'};`
    )
    .join(' ');
  const shadowCss =
    css.replace(FONT_FACE, '').replaceAll(':root', ':host') +
    `\n@layer properties { *, ::before, ::after, ::backdrop { ${defaults} } }`;

  function declareFonts() {
    if (document.getElementById('sailor-ui-fonts')) return;
    const style = document.createElement('style');
    style.id = 'sailor-ui-fonts';
    style.textContent = fontCss;
    document.head.append(style);
  }

  /** The admin's light or dark mode, as the editor last chose it there. */
  function prefersDark(): boolean {
    const chosen = localStorage.getItem('mode-watcher-mode');
    if (chosen === 'dark' || chosen === 'light') return chosen === 'dark';
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
</script>

<script lang="ts" generics="P extends Record<string, unknown>">
  import { mount, unmount, untrack, type Component } from 'svelte';
  import ShadowContent from './ShadowContent.svelte';

  type Props = {
    component: Component<P>;
    props: P;
  };

  let { component, props }: Props = $props();

  // Set up once: the component reads the props through getters, not the attachment
  const host = (element: HTMLElement) => untrack(() => attach(element));

  function attach(element: HTMLElement) {
    declareFonts();
    const shadow = element.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = shadowCss;
    const root = document.createElement('div');
    const dark = prefersDark();
    root.className = 'text-foreground font-sans antialiased';
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    shadow.append(style, root);

    const app = mount(ShadowContent, {
      target: root,
      props: {
        get component() {
          return component as Component<Record<string, unknown>>;
        },
        get props() {
          return props;
        },
        portal: root
      }
    });

    return () => {
      unmount(app);
      shadow.replaceChildren();
    };
  }
</script>

<div data-sailor-ui {@attach host}></div>
