# Retro Summer Memo — Sol Rayado (California Dusk)

The primary mark distills the California dusk sun from the landing page into a
clean, open silhouette: a warm golden-apricot dome sliced by three horizontal
sunset bars that subtly echo the lines of a memo. It scales crisply down to
16px favicons without needing a surrounding frame.

## Artwork

- `retro-summer-memo.svg`: primary California dusk sliced sun, transparent background.
- `retro-summer-memo-mono.svg`: single-color version (`#51445F` / `currentColor`) for print and monochrome uses.
- `retro-summer-memo-page.svg`: secondary document/memo variant framing the sliced sun inside a minimalist folded plum page — kept ready for CV/attachment contexts.
- `retro-summer-memo-page-mono.svg`: single-color version of the document variant.
- `identity-preview.png`: brand sheet showing primary mark, page variant, wordmark, and small-size variants.
- `retro-summer-memo-lockup.png`: high-resolution full lockup on a transparent background.
- `sunrise-icon-*.png`: browser and installed-app derivatives.
- `sunrise-og.png`: 1200×630 social sharing image.

## Wordmark

The brand name is always written in full as **Retro Summer** *Memo* in a single
editorial line using soft Fraunces (`SOFT: 100, WONK: 1`), with *Memo* set in
soft italic warm apricot (`#E9BDAB` on dark, `#A65B49` on light) — matching the
landing hero typography. In compact spaces (favicons, mobile headers, narrow
sidebars), show the standalone mark without truncating or abbreviating the name.

The production lockup lives in `src/ui/components/brand/Brand.tsx` and
`src/ui/components/brand/brand.css`. Both `variant="sun"` (default) and
`variant="page"` are supported on `LogoMark` and `Brand`.

## Palette

- Solar gold: `#F8CE88`
- Sunset apricot: `#EE9E7A` / `#E9BDAB`
- Coral bar: `#E38E7D`
- Dusk rose: `#C67F91`
- Dusk mauve: `#957298`
- Deep plum: `#534361`
- Warm paper: `#F5F2ED`
- Night: `#141416`

## Preserved versions

`backup/sunset-memo.svg` is the original illustrated sunset/document logo.
Its PNG exports (`icon-*.png`) and sharing image (`og.png`) are preserved in this
directory, along with the original React components in `src/ui/components/brand/backup/`.
