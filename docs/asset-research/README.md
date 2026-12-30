# Asset Research — Technology Icon Sourcing (Phase 1, Task 1.1)

**Status:** research complete; all stored icons are **research candidates — not
approved, not shipped**; pending human review of cloud-vendor terms
**Created:** 2026-12-29
**Scope:** sourcing + licensing + provenance for offline technology icons
**Later implementation:** eleven Devicon assets are now offered in two optional
upstream downloads initiated explicitly by the user (not bundled). Their pinned metadata and the MIT
notice are in the app; individual brand policies still apply. The status
statements below describe the original research snapshot, not blanket
approval of the remaining candidates or cloud packs.
**Not in scope:** wiring anything into the app. `package.json`, app source, and
other working files were not touched. Nothing was committed or pushed.

---

## 1. Bundling policy (user directive, 2026-12-29)

Large icon collections must **not** be bundled or built into the repo. This
folder therefore has three clearly separated tiers:

| Tier | What it is | Where |
|---|---|---|
| **Sample candidates (stored, NOT approved/shipped)** | 59 curated icons (~572 KB) + license texts + verification evidence, kept for evaluation only | `icons/`, `licenses/`, `verification/`, `manifest.json` → `candidateAssets` |
| **Optional download packs** | Full collections researched (source, size, license, version, checksum, attribution) but **not stored** — fetched explicitly when needed | `manifest.json` → `optionalDownloadPacks` |
| **Not yet redistributable** | Vendor packages whose terms do **not** grant bundling/redistribution — research only, do not download into the product | `manifest.json` → `notRedistributable` |

Nothing in this folder is approved or shipped; every stored asset carries
`approvalStatus: research-candidate-not-approved` in the manifest.

Total folder size: **~1.8 MB** (icons 572 KB, verification sheets 1.0 MB,
licenses 40 KB, docs/manifest ~80 KB).

---

## 2. Sources and licenses (primary sources, verified 2026-12-29)

| Source | Version pinned | License (file) | Brand rights | Status (evidence-based, not a legal opinion) |
|---|---|---|---|---|
| Devicon | `v2.18.0` (2026-10-25) | **MIT** (`licenses/devicon-LICENSE-MIT.txt`) | Logos remain trademarks of owners | research candidate — upstream license file is MIT |
| SVG Logos (gilbarbara/logos, svglogos.dev) | commit `875d71c5a8e4aa90a33f8b3ea15b8945de9cc183` | **CC0-1.0** (`licenses/svg-logos-LICENSE-CC0.txt`) | CC0 §4(a): no trademark rights waived | research candidate — upstream license file is CC0-1.0 |
| Simple Icons | tag `16.42.0` (2026-12-27) | **CC0-1.0** + per-icon overrides (`licenses/simple-icons-LICENSE-CC0.md`) | `DISCLAIMER.md`: CC0 ≠ trademark clearance; per-icon license may differ | research candidate — CC0 default verified per-icon at pinned tag; brand rights not cleared |
| Iconify | — (aggregator only) | site tooling Apache-2.0; per-set metadata from `api.iconify.design/collections` | inherits upstream per-set | **not used as an asset source** |
| Azure official icons | `Azure_Public_Service_Icons_V25` (zip 2026-11-04) | Microsoft permitted-use terms (`licenses/azure-icon-terms.txt`) | no crop/flip/rotate; label required; product-specific use only | **research candidate, usage-restricted** (8-icon sample) — needs explicit human review |
| AWS official icon package | `Icon-package_07312026` | **no license file in zip**; page grants use "to create architecture diagrams" only | AWS brand guidelines apply | **pending-review — nothing stored** |
| AWS via awslabs/aws-icons-for-plantuml | tag `v23.1` (2026-09-01) | **CC-BY-ND 2.0** icons / MIT code (`licenses/aws-icons-for-plantuml-LICENSE-CC-BY-ND-2.0.txt`) | attribution + no-derivatives | **research candidate, ND-restricted** (3-PNG sample) — needs explicit human review |
| GCP official icons | `core-products-icons.zip` | **no license file in zip**, no redistribution statement on `cloud.google.com/icons` | Google Cloud brand guidelines apply | **pending-review — nothing stored** |

### Exact permission quotes

**Azure** (page + `Microsoft_Terms_of_Use.pdf`, identical):

> "Microsoft permits the use of these icons in architectural diagrams, training
> materials, or documentation. You can copy, distribute, and display the icons
> only for the permitted use unless granted explicit permission by Microsoft.
> Microsoft reserves all other rights."

Don'ts (page + FAQ): no crop/flip/rotate/distort; full service name must appear
near the icon; icons may only represent the Microsoft product they were designed
for.

**AWS official package** (`aws.amazon.com/architecture/icons`):

> "We allow customers and partners to use these toolkits and assets to create
> architecture diagrams."

No redistribution/bundling grant, no license file inside the zip → **not stored**.

**GCP** (`cloud.google.com/icons`):

> "Official library for Google Cloud product icons … The product icons you need
> for your diagrams, technical documentation, and more."

Use in diagrams/documentation is indicated; redistribution/bundling is **not**
stated, zip contains no license file → **not stored**.

---

## 3. Sample candidates (small, stored for evaluation — NOT approved)

59 assets, each with `sha256`, source URL, pinned version, license file,
attribution, brand-rights note, usage status, `approvalStatus`
(`research-candidate-not-approved`) and `sourceUrlVerification` in
`manifest.json → candidateAssets`.

| Directory | Count | Source | License |
|---|---|---|---|
| `icons/devicon/` | 37 | Devicon v2.18.0 (files named `<name>-original.svg`, matching upstream) | MIT |
| `icons/svg-logos/` | 7 | gilbarbara/logos @875d71c | CC0-1.0 |
| `icons/simple-icons/` | 4 | Simple Icons 16.42.0 (`traefikproxy.svg` — upstream slug, not `traefik`) | CC0-1.0 (no per-icon override on these 4) |
| `icons/azure-official/` | 8 | Azure Public Service Icons V25 (sourceUrl = zip; entry path in `sourceEntry`) | Microsoft permitted-use (restricted) |
| `icons/aws-plantuml-cc-by-nd/` | 3 | awslabs/aws-icons-for-plantuml v23.1 | CC-BY-ND 2.0 (PNG 64×64, no derivatives) |

Selection rule: devicon `-original` (colored, MIT) → SVG Logos (CC0) →
Simple Icons (mono, CC0). Cloud vendor icons come only from official sources
whose terms were read; never copied from third-party collections.

### Attribution requirements when used

- **MIT (devicon):** retain `licenses/devicon-LICENSE-MIT.txt` notice.
- **CC0 (svg-logos, simple-icons):** no conditions; trademark rights still belong
  to owners — refer to products, never imply endorsement.
- **Azure:** only inside diagrams/docs/training; label the full service name near
  the icon; never alter the file.
- **AWS CC-BY-ND:** credit "Amazon Web Services, via AWS Icons for PlantUML,
  CC-BY-ND 2.0" + license link; use files unmodified.

---

## 4. Optional download packs (researched, NOT stored)

Full collections are documented in `manifest.json → optionalDownloadPacks` with:
official source URL, pinned version, license + brand rights, redistribution
stance, integrity metadata, exact fetch command, and attribution string.

**Integrity metadata policy (2026-12-29):** large packs are **not downloaded**
proactively — not even to temp. Sizes/checksums come from official metadata only:

- npm packages (Simple Icons, Devicon): `unpackedSize`, `fileCount`, `shasum`,
  `integrity` from `registry.npmjs.org` version documents.
- GitHub repos (SVG Logos, AWS PlantUML): `size` (repo working tree, KB) from
  the GitHub API — **not** the tarball size.
- Azure / AWS / GCP vendor zips: one-time research download earlier in this pass
  (used only to read terms; not stored) → local `archiveBytes` + `sha256`
  recorded, explicitly labeled as local measurement (vendors publish no checksum).
- Anything not obtainable from official metadata is marked
  **`unknown`** with the reason (e.g. codeload tarballs are served chunked with
  no `content-length`). No size/checksum is claimed where none was verified.

Packs covered: Simple Icons 16.42.0, Devicon v2.18.0, SVG Logos @875d71c,
AWS Icons for PlantUML v23.1, Azure Public Service Icons V25 (restricted use).

Archive checksums for the three vendor zips (Azure/AWS/GCP) are also recorded in
`licenses/vendor-package-checksums.txt`.

---

## 5. Not yet redistributable (do NOT bundle)

| Package | Why blocked | Alternative taken |
|---|---|---|
| AWS official Icon package | use-for-diagrams permission only; no license file; no redistribution grant | 3 AWS PNGs from awslabs (CC-BY-ND 2.0) |
| GCP core product icons | no license file; no redistribution statement | mono Google Cloud mark from Simple Icons (CC0 file, brand caveat) |
| Apache ActiveMQ | absent from Simple Icons 16.42.0, Devicon v2.18.0, SVG Logos @875d71c | none — slot left empty |
| AWS / Azure standalone brand marks | absent from all three open collections | use cloud service icons instead; never hand-draw vendor logos |

Action items: human/legal review of AWS and Google Cloud brand terms before any
bundling decision; decide whether to audit `activemq.apache.org` brand assets in
a follow-up.

---

## 6. Verification

### Visual (2026-12-29)

All 59 candidate assets were rendered into labelled contact sheets (SVG via
macOS `qlmanage`; PNGs embedded as data URIs) and visually compared to their
technology labels. **Result: all match, none rejected.**

Evidence:

- `verification/verify-batch1-devicon-logos-si.png` (24 icons)
- `verification/verify-batch2-devicon-logos-si.png` (24 icons)
- `verification/verify-cloud-subset.png` (11 icons: 8 Azure + 3 AWS)

### sourceUrl audit (2026-12-29, after audit finding)

Every `sourceUrl` in the manifest was re-checked individually (small files only,
no collections downloaded): HTTP fetch + `sha256(upstream bytes)` compared to
`sha256(local file)`.

**Result: 59/59 verified — 0 mismatch, 0 unverified.**

- **51 direct hash matches** (37 devicon + 7 SVG Logos + 4 simple-icons + 3 AWS PNG).
- **8 Azure** — not per-icon fetchable (icons ship only inside the official
  zip): sourceUrl (zip) HEAD-checked `200`, local file byte-compared against
  the zip entry with the zip SHA-256 anchored in
  `licenses/vendor-package-checksums.txt` → `verified-hash-match-against-anchored-archive`.

Fixes applied because of the audit (evidence-based, only where proven):

1. **37 devicon URLs were 404** — generated as `icons/<name>/<name>.svg`, but
   upstream stores `icons/<name>/<name>-original.svg`. Verified: fetched each
   corrected URL, hash matches the local file. Local files renamed to
   `<name>-original.svg` to match upstream and `inventory.json`.
2. **`traefik` slug was 404** — Simple Icons slug is `traefikproxy`. Verified by
   fetch + hash match; local file renamed `traefikproxy.svg`, coverage/inventory
   updated.
3. **8 Azure `sourceUrl`s were descriptive strings, not fetchable** — replaced
   with the plain zip URL plus a `sourceEntry` field (path inside the zip).

No asset was marked verified without matching-hash (or anchored-archive)
evidence; anything unproven would be `sourceUrlVerification.status=unverified`.

Evidence: `verification/source-url-audit-2026-12-29.json` (per-asset results).

Integrity: per-asset SHA-256 in `manifest.json`; vendor archive SHA-256 in
`licenses/vendor-package-checksums.txt`.

---

## 7. Caveats / blockers

1. **Inventory is a draft.** The request gave only examples ("Postgres, Kafka,
   dst."), so a representative 51-technology architecture-stack list was
   reconstructed. `inventory.json` records per-source availability. **Confirm the
   final list with the requester before Phase 1.2.**
2. **AWS & GCP official packs blocked** pending legal review (sections 5).
3. **Azure is not a general icon license** — restricted to
   diagrams/training/documentation with labeling rules. Review before any other
   use.
4. **Simple Icons per-icon licenses vary** (e.g. Apache Kafka=Apache-2.0,
   Jenkins=CC-BY-SA-3.0, Git=CC-BY-3.0, Rust/PHP=CC-BY-SA-4.0,
   OpenTelemetry=CC-BY-4.0). The 4 stored candidate icons carry the CC0 default —
   verified against `data/simple-icons.json` at the pinned tag — but any future
   pick must be checked individually (`manifest.json → candidateAssets[].iconData`).
5. **Iconify is an aggregator**, not a rights source: metadata comes from
   `api.iconify.design/collections`, assets from upstream sets. Always trace back
   to the upstream license.
6. **No final legal claims.** Statuses in this folder describe *what the cited
   primary sources say* (license files, vendor terms quotes) plus verification
   evidence — not legal approval. Approval for shipping anything here is an
   explicit human decision, especially for Azure/AWS candidates.

---

## 8. Files

```
docs/asset-research/
├── README.md                      ← this file
├── manifest.json                  ← per-asset records + pack research (3 tiers)
├── inventory.json                 ← 51 technologies × source availability
├── icons/
│   ├── devicon/                   37 SVG (MIT)
│   ├── svg-logos/                 7 SVG (CC0)
│   ├── simple-icons/              4 SVG (CC0)
│   ├── azure-official/            8 SVG (Microsoft permitted-use, restricted)
│   └── aws-plantuml-cc-by-nd/     3 PNG (CC-BY-ND 2.0)
├── licenses/                      license texts + Azure terms + vendor checksums
└── verification/                  contact-sheet PNGs + sourceUrl audit JSON (proof)
```
