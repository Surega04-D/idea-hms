# Enable GitHub Actions

The complete verification workflow is supplied as `verify.yml` here. It runs source guards and the browser/API workflow against a fresh Moqui/PostgreSQL stack.

The initial publisher's GitHub OAuth token has `repo` access but not `workflow` scope. GitHub rejected uploading `.github/workflows/verify.yml`. The application source is published normally and local verification passed; the workflow is stored as a template until that permission is available.

To activate it from your own authenticated terminal:

```powershell
gh auth refresh -h github.com -s workflow
git switch -c codex/enable-ci
New-Item -ItemType Directory -Force .github/workflows
Copy-Item docs/infra/ci/verify.yml .github/workflows/verify.yml
git add .github/workflows/verify.yml
git commit -m "ci: enable clinic verification"
git push -u origin codex/enable-ci
gh pr create --draft --title "Enable clinic verification" --body "Activate the supplied source guards and isolated clinic workflow checks."
```

Follow GitHub's authorization instructions during the first command. Review the Actions results before merging. Repository-owner permission and an available Actions allowance are required.
