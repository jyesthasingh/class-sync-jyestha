<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep usage activity and feedback name-free; expose only aggregated insights and write/read records through server functions, because ClassSync is open and login-free.
- Read uploaded PDFs in the browser with PDF.js, extract each page locally, and reuse the existing OCR server function only for scanned pages so contributors can review text before it is saved.
