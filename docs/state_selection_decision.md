# State Selection Decision Scorecard — A4I 2026 Early Intervention

## Executive Recommendation

> [!TIP]
> **Primary Recommendation: Mississippi (`MS`) — `4.50 / 5.00`**
> Simplest single-agency IDEA Part C governance (**MSDH *First Steps***), cleanest contiguous map corridor (**Mississippi Delta -> Jackson**), steepest 45-day compliance gap (`52.5%`–`65.8%`), zero leading-zero FIPS traps, and zero setup friction as the repository's default state.

* **Runner-Up #1 (Smallest & Tightest Map): Alabama (`AL`) — `4.25 / 5.00`** — Smallest dataset (`43` tracts) and best provider spread (`5` of `6` counties have providers), with only one extra guardrail (leading-zero FIPS `01`).
* **Runner-Up #2 (Best Metro-vs-Rural Contrast): Georgia (`GA`) — `4.13 / 5.00`** — Simple DPH *Babies Can't Wait* governance and an intuitive Metro Atlanta (`Fulton`) vs. rural South Georgia contrast.
* **Familiarity Wildcard: New York (`NY`) — `3.23 / 5.00`** — Worth considering **only** if you intentionally anchor your 3-minute visual demo on **The Bronx** (where your NYC familiarity shines and `18` of `30` providers sit alongside an `86.2%` max zero-vehicle rate), rather than trying to visualize all `6` dispersed counties at once.
* **Recommend Avoiding: Texas (`3.00`) & California (`2.23`)** — Severe map zoom-out distortion (`6.8°–8.2°` spans with `0` providers in major counties like Dallas, Santa Clara, Shasta, and Imperial) plus CA's complex 21-Regional-Center / Lanterman Act governance.

---

## 1. Weighted Decision Scorecard

**Weights applied:** Regulatory Simplicity (`30%`) · Visualization & Geographic Clarity (`25%`) · Regional & Sociological Familiarity (`25%`, weighted for slight NYC familiarity, not rural NY) · Dataset & Scope Size (`20%`). Scores on a `1` (hardest) to `5` (best/simplest) scale.

| Rank | State | Reg. Simplicity (`30%`) | Visual & Geo Clarity (`25%`) | Regional Familiarity (`25%`) | Size & Scope (`20%`) | **Weighted Total** | Key Risk / Watchout |
|---:|---|---:|---:|---:|---:|---:|---|
| **1** | **MS** *(default)* | **5.0** | **5.0** | 3.0 | **5.0** | **4.50** | Rural Delta context is unfamiliar locally, but universally understood by judges |
| **2** | **AL** | 4.5 | **5.0** | 3.0 | 4.5 | **4.25** | Leading-zero FIPS (`01`) — must keep GEOIDs as `STRING` |
| **3** | **GA** | 4.5 | 4.0 | 3.5 | 4.5 | **4.13** | Slightly wider map (`2.99° × 2.29°`) than MS/AL |
| **4** | **NY** | 3.0 | 2.5 | **4.0** | 3.5 | **3.23** | 5 of 6 counties are rural upstate; NYC DOHMH vs. county EIO split; 300-mi map gap |
| **5** | **TX** | 3.5 | 2.0 | 3.0 | 3.5 | **3.00** | `6.82° × 5.54°` sprawl; Dallas County has 18 tracts but **0 providers** |
| **6** | **CA** | 2.0 | 1.5 | 3.0 | 2.5 | **2.23** | 21 Regional Centers + Lanterman Act; `8.20°` tract span vs. providers only in 2 counties; FIPS `06` |

---

## 2. Track-Fit Rating System (Optional Starter Tracks + Custom Track Angles)

Because tracks are optional and your team can define its own workflow, the table below rates how naturally each state supports the three starter tracks (`1–5`) and highlights the strongest **custom track** angle each state unlocks.

| State | Track 1: Today's Toddler Referral *(Live Routing)* | Track 2: Quarter's Network Audit *(Bounce Hubs)* | Track 3: Community Screening Season *(Mobile Placement)* | Best Custom Track Angle |
|---|---:|---:|---:|---|
| **MS** | **4 / 5** — Clear rural-to-Jackson routing tension; strong Medicaid & distance trade-off | **5 / 5** — Steepest regional compliance drop (`52.5%` Delta vs. `65.8%` Capital); cleanest 3-region MSDH alignment | **5 / 5** — Tight contiguous high-poverty Delta cluster (`31.2%` avg poverty) makes mobile screening placement visually obvious | **Tele-Assessment & Rural Transit Guardrail Router:** Automatically flags when a <=45-day path requires >40 km travel from a zero-vehicle Delta tract and triggers MSDH telehealth coaching fallback |
| **AL** | **4 / 5** — Providers span 5 of 6 counties, giving rich multi-county routing choices | **5 / 5** — Sharp Black Belt (`54.5%`) vs. Birmingham Metro (`71.6%`) compliance gap | **4 / 5** — Compact Black Belt cluster (`43` tracts), easy to rank top 3 mobile screening sites | **Pre-Handoff Packet Completeness & Broadband Check:** Combines AEIS pre-fax validation with rural broadband/telehealth readiness |
| **GA** | **4 / 5** — Strong Atlanta-to-South GA contrast; high zero-vehicle pockets (`56.4%` max) | **4 / 5** — Clean 3-district DPH *Babies Can't Wait* audit (`56.4%`–`70.7%`) | **5 / 5** — High poverty (`70.9%` max) and zero-vehicle tracts in South GA + Fulton give stark prioritization signal | **Metro-Spillover vs. Rural Desert Allocator:** Balances Fulton County urban congestion against Southwest GA provider scarcity |
| **NY** | **5 / 5** *(in Bronx)* — Highest bilingual + zero-vehicle (`86.2%` max) urban triage realism | **3 / 5** — Flattest agency compliance range (`55.2%`–`58.3%`), weaker regional contrast | **4 / 5** — Clear Bronx hyper-dense screening hubs vs. upstate rural deserts | **NYC Urban Transit vs. Upstate Desert Dual-Mode Triage:** Uses your NYC familiarity for Bronx bus/subway-reachable routing while flagging upstate counties for NYSDOH-compliant tele-intervention (with explicit parental consent rules) |
| **TX** | **4 / 5** — Strongest real-world Spanish bilingual demand (Rio Grande Valley) | **4 / 5** — Clear RGV/Piney Woods (`57.6%`) vs. North TX (`70.9%`) gap | **3 / 5** — Tracts spread across 3 distant corners of Texas; hard to visualize on one map | **Border-Region Bilingual Capacity Simulator:** Quantifies how adding 1–2 Spanish-bilingual evaluators in Starr/Hidalgo collapses 4-hop bounce chains |
| **CA** | **3 / 5** — Real bilingual need, but all 30 providers sit only in Fresno & Merced | **3 / 5** — High baseline compliance (`61.7%`–`74.9%`); Regional Center rules complicate the pitch | **2 / 5** — 4 of 6 counties have 0 local providers, making local screening-to-eval capacity hard to show | **Central Valley High-Volume Triage:** Focus exclusively on Fresno + Merced (ignoring Shasta/Imperial) for high-volume caseload balancing |

---

## 3. State-by-State Briefs (Regulations, Geography & Repo Reality)

### 1. Mississippi (`MS`) — Best Overall Balance
* **Regulations (5/5):** Administered centrally by the **Mississippi State Department of Health (MSDH)** as *First Steps* (Miss. Code § 41-87), organized into 3 public health regions overseeing Local Early Intervention Programs (LEIPs). Standard 0–36 month eligibility (developmental delay or diagnosed condition) and OSEP/ECTA-aligned **telehealth** for rural coaching.
* **Repo Geography & Visualization (5/5):** `64` tracts (`15,512` children under 5) across `6` contiguous counties (`Bolivar, Coahoma, Leflore, Sunflower, Washington` in the Delta + `Hinds`/Jackson). Tight `2.11° × 0.96°` tract span (`1.78° × 0.86°` providers) fits cleanly on a single screen in a 3-minute video without losing map detail.
* **Sociological Story:** High rural poverty (`31.2%` mean) and limited rural transit make the 45-day clock and `paper_fax` bounce hubs immediately intuitive to any judge.

### 2. Alabama (`AL`) — Best Compact Alternative
* **Regulations (4.5/5):** Administered by the **Alabama Department of Rehabilitation Services (ADRS)** as the *Alabama Early Intervention System (AEIS)*, partnering with 50+ local programs across 67 counties. Supports voluntary telehealth/virtual coaching within natural environments.
* **Repo Geography & Visualization (5/5):** Smallest footprint (`43` tracts, `9,396` children under 5, `1.69° × 1.85°` span) spanning Birmingham (`Jefferson`) and the Western Black Belt (`Dallas, Lowndes, Perry, Sumter, Wilcox`), with providers distributed across **5 of 6 counties** (highest spatial balance in the repo).
* **Watchout:** Leading-zero FIPS (`01`) — strictly preserve `census_tract_geoid` and `county_fips` as `STRING`.

### 3. Georgia (`GA`) — Best Metro + Rural Hybrid
* **Regulations (4.5/5):** Administered by the **Georgia Department of Public Health (DPH)** as *Babies Can't Wait (BCW)* across public health districts, with clear two-category eligibility and telehealth/tele-intervention for rural areas.
* **Repo Geography & Visualization (4/5):** `57` tracts (`14,505` children under 5, `2.99° × 2.29°` span) linking Metro Atlanta (`Fulton`) to rural Southwest/Southeast GA (`Dougherty, Crisp, Terrell, Emanuel, Ware`), with providers in 4 of 6 counties.

### 4. New York (`NY`) — Conditional Familiarity Wildcard
* **Regulations (3/5):** Dual-tier structure under **NYSDOH** (`PHL § 2500-l`, `10 NYCRR § 69-4`), operationally delegated to **county Early Intervention Officials (EIOs)** upstate and **NYC DOHMH** across the five boroughs. Telehealth is permitted but carries stricter statutory guardrails (separate written parental consent, exact IFSP duration fidelity, physical in-state residency).
* **Repo Geography & Visualization (2.5/5):** `89` tracts (`23,511` children under 5) spanning `4.18° × 5.75°`. **The Bronx** holds `18` of the `30` providers (`86.2%` max zero-vehicle rate), while the other `5` counties are rural upstate (`Delaware` 9 providers, `St. Lawrence` 3, and `Chautauqua`/`Niagara`/`Franklin` 0).
* **How to use NY if you pick it:** Leverage your NYC familiarity by zooming your live demo UI onto **The Bronx** (framing transit/bilingual routing there) and treating upstate rural counties as a secondary Equity Audit contrast.

### 5. Texas (`TX`) — High Visual Friction
* **Regulations (3.5/5):** Administered by **Texas HHSC** (*Early Childhood Intervention / ECI*) via contracted local subrecipients; telehealth explicitly counts as "face-to-face" delivery.
* **Repo Geography & Visualization (2/5):** `72` tracts (`29,599` children under 5) sprawled across `6.82° × 5.54°` (Dallas, East TX Piney Woods, and Rio Grande Valley). **Dallas County has 18 tracts but 0 providers**, making live map routing look broken unless heavily explained.

### 6. California (`CA`) — Highest Regulatory & Visual Friction
* **Regulations (2/5):** Most intricate system in the US: **DDS** contracts with **21 private non-profit Regional Centers** intersecting with the **Lanterman Act**, plus **Local Educational Agencies (LEAs)** for low-incidence disabilities, plus 3 eligibility tiers. Explaining this cleanly eats precious time in a 3-minute video.
* **Repo Geography & Visualization (1.5/5):** Largest dataset (`101` tracts, `41,144` children under 5) with a massive `8.20° × 7.84°` tract span (Shasta to Imperial), **yet all 30 providers are concentrated solely in Fresno (18) and Merced (12)**. Also carries the leading-zero FIPS trap (`06`).

---

## 4. Verification & Primary Sources

All repo metrics (tract counts, under-5 populations, county distributions, provider coverage, and lat/lon bounding boxes) were verified directly against the 6-state GeoParquet files in `data/*.parquet`. Regulatory and governance summaries were verified against federal/state sources:
* **Mississippi:** Mississippi State Department of Health (*First Steps*, Miss. Code § 41-87) & U.S. Dept. of Education (`ed.gov` / `ms.gov`).
* **Alabama:** Alabama Dept. of Rehabilitation Services (*AEIS*, `alabama.gov`) & OSEP Indicator 7 (`ed.gov`).
* **Georgia:** Georgia Dept. of Public Health (*Babies Can't Wait*, `georgia.gov`) & OSEP (`ed.gov`).
* **Texas:** Texas HHSC (*Early Childhood Intervention*, 26 TAC / Cornell LII & `ed.gov`).
* **California:** California Dept. of Developmental Services (*Early Start*, Title 17 CCR / Lanterman Act, `ca.gov`).
* **New York:** NYS Dept. of Health (*NYEIP*, PHL § 2500-l / 10 NYCRR § 69-4, `ny.gov`), NYC DOHMH (`nyc.gov`), and OSEP (`ed.gov`).
