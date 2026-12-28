# `<juel-widget>`

Another website's page in this one, or a piece of HTML, shut in a sandboxed frame.

```html
<juel-widget src="https://example.org/book" label="Book a visit" height="480">
  <a href="https://example.org/book">Open Book a visit</a>
</juel-widget>

<juel-widget label="Counter" height="120"><pre><code>&lt;button&gt;…&lt;/button&gt; &lt;script&gt;…&lt;/script&gt;</code></pre></juel-widget>
```

| Attribute | |
|---|---|
| `src` | The page's address. `https` only |
| `label` | What it is: the card's words, and the frame's name to a screen reader |
| `height` | In pixels, 40 to 4000; 480 when it isn't given. A `height` in the element's own style wins |
| `live` | `auto`; `now`: in a preview too, and without waiting to be seen; `off`: only the card |

With no `src`, it shows the HTML in the `<pre>` inside it, written as text.

**It loads when it's first seen**, so one further down a page, or on another slide, asks the other website for nothing.

**A card stands in for it** where it can't be live: on paper, in a Logbook report, and in an editor's preview (a `srcdoc` or `blob:`
page, which is made again at every change). The card has its name, its website and what's inside the element: put a link there.
Where Juel isn't loaded at all, what's inside is what shows.

## What it may do

The frame can run scripts, send forms and open a new tab. It can't take the page round it anywhere else.

- **Pasted code** has an origin of its own: it can't read the page, its cookies or anything the page keeps. A widget that needs to
  keep something in the browser won't work this way; use its `https` address.
- **Another website** keeps its own cookies, as in a tab. An address on the page's own website is treated as pasted code is.
- **A page whose Content-Security-Policy stops scripts** stops the pasted code's too. The card comes back, and says so.

Some websites refuse to be shown inside another, and the frame stays empty: a page can't tell. Most of those offer an address to embed.

(`<juel-embed>` is for a page's own files, a shared header or a Markdown file, and isn't sandboxed.)
