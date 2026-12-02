# Original brand backup

`Brand.tsx` and `brand.css` preserve the original memo logo and the Re·Su·Me wordmark.
To restore just the original logo, copy the `LogoMark` function from this backup into
the parent `brand/Brand.tsx` and restore its `useId` import from React. Keep the current
font imports, wordmark and CSS so the new typography and full app name remain intact.
`LogoMark` keeps the same API.

The original public assets are also preserved, without overwriting them:

- `/favicon.svg`, `/favicon.ico`, `/favicon-48.png`
- `/apple-touch-icon.png`
- `/icon-192.png`, `/icon-512.png`, `/icon-maskable-512.png`
- `/og.png`

The new identity uses files under `/brand/`. To restore the original browser/app icons
and sharing image, point `index.html` and `public/site.webmanifest` back to the paths above.
