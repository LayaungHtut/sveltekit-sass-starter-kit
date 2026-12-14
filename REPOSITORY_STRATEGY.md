# Repository strategy for SaaSForge by YOUTHs

**Audience:** YOUTHs leadership. **Seller-only — not shipped to buyers.** This document analyses where SaaSForge's source code could live and who could see it. **No decision has been made**, and none is implied by the current setup. It is not legal advice; the license questions it touches are covered in `LICENSE_OPTIONS.md`.

## Where things stand

- YOUTHs publishes code under the [YOUTHsOrg](https://github.com/YOUTHsOrg) GitHub organization.
- SaaSForge's license is currently **MIT** (copyright YOUTHs). Under MIT, a repository's visibility is the only thing that keeps the code from being public: anyone who receives a copy may publish it.
- The release process (`npm run release`) already produces a buyer archive that excludes seller-only documents such as this one. That works with any of the approaches below.
- Pricing, the updates policy and the support policy are not decided (`COMMERCIALIZATION.md`).

## Approach 1 — Public repository

The full SaaSForge source is public on GitHub under YOUTHsOrg.

**Benefits**

- **Community visibility.** Developers can find, star, try and share SaaSForge. For a youth-driven organization building a reputation, this is the most direct way to be seen.
- **Portfolio value.** YOUTHs members who worked on SaaSForge can point employers and clients to real, reviewed, tested code — directly in line with the YOUTHs mission of real-project experience and fair recognition.
- **Trust.** Buyers of services (support, custom development, hosting) can inspect the quality before paying.
- **Contributions.** Outside developers can report bugs and propose fixes.

**Risks**

- **Copying.** Anyone can take the code. With MIT, they may also legally republish and resell it.
- **Difficult monetization.** Selling code that is free to download is hard. Revenue would have to come from something else: support, updates on a schedule, a hosted version, custom work, training or sponsorship.
- **Maintenance load.** Public issues and pull requests need someone to answer them; unanswered ones look worse than none.
- **Security disclosure.** A public repository needs a process for receiving and fixing vulnerability reports privately.

**Fits if** SaaSForge's main purpose is reputation, learning and member portfolios, and revenue is expected from services rather than the code itself.

## Approach 2 — Private commercial repository

The source stays private. Buyers receive the release archive (or access to a private repository) under the chosen license.

**Benefits**

- **Easier selling.** The code is what the customer pays for, so its value is not undercut by a free copy. Pricing and packaging are straightforward.
- **Controlled distribution.** Combined with a Commercial Source License, YOUTHs has grounds to act against republished copies.
- **Less public maintenance.** Support happens with paying customers through a channel YOUTHs chooses.

**Risks**

- **Less visibility.** Developers cannot find or evaluate the product on GitHub; marketing has to rely on the website, docs, screenshots and word of mouth.
- **Less portfolio value for members.** Contributors cannot freely show the code; YOUTHs might need to agree on what members may show (for example excerpts, or the public docs).
- **License still matters.** Under MIT, the first buyer may publish the code, so a private repository alone does not protect it. A private repository and a commercial license go together.
- **Buyer trust.** Without public code, buyers rely on the documentation, screenshots and demo; a public live demo and the published docs become more important.

**Fits if** SaaSForge is intended as a revenue-generating product and YOUTHs is ready to define pricing, support and a commercial license.

## Approach 3 — Open-core

A useful core is public (for example under MIT), while additional parts are sold. For SaaSForge, a possible split — for illustration only, not a recommendation:

| Public core (example)                                   | Commercial edition (example)                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------- |
| Authentication, sessions, basic organizations and roles | Billing layer and Stripe adapter                                           |
| App shell, UI components, documentation site            | Audit log, API keys and REST API, advanced permission and plan limits      |
| Test setup and a subset of the tests                    | Full test suites, security audit notes, upgrade support and priority fixes |

**Benefits**

- **Community and business model together.** The public core builds visibility, trust and member portfolios; the commercial edition carries the revenue.
- **A natural funnel.** Developers start with the free core and upgrade when their product needs the rest.
- **Clear story for YOUTHs.** "Learn and build with the open core; buy the full kit to launch" matches both the youth-development mission and the product goal.

**Risks**

- **Engineering cost.** The codebase has to be split cleanly and kept split: two editions, two release processes, and changes that must land in both.
- **Drawing the line.** Too little in the core and it looks like a teaser; too much and nobody needs the paid edition. The line usually moves over time.
- **License and ownership work.** The core and the commercial edition need different licenses, and YOUTHs must hold the rights to all of it (see `LICENSE_OPTIONS.md`).
- **Community expectations.** Contributors to the core may expect features to stay free.

**Fits if** YOUTHs wants both visibility and revenue and has the capacity to maintain two editions.

## Comparison

| Consideration                      | Public repository     | Private commercial repository           | Open-core                                 |
| ---------------------------------- | --------------------- | --------------------------------------- | ----------------------------------------- |
| Visibility for YOUTHs              | High                  | Low                                     | Medium to high                            |
| Portfolio value for members        | High                  | Low (needs an agreement)                | Medium to high (core is public)           |
| Revenue from the code itself       | Low                   | High                                    | Medium                                    |
| Protection against copying         | None under MIT        | Good with a commercial license          | Partial (commercial part only)            |
| Effort to set up                   | Low                   | Medium (license, sales setup)           | High (split, two editions)                |
| Ongoing maintenance                | Public issues and PRs | Customer support                        | Both                                      |
| Works with the current MIT license | Yes                   | Only until the first buyer publishes it | Core yes; paid part needs another license |

## Questions for YOUTHs leadership

1. What is SaaSForge's primary goal for the next year: visibility and member experience, revenue, or both?
2. Who will maintain the repository, answer issues and support buyers — and how is that work recognized under the "fair contribution, fair reward" value?
3. Should members be able to show SaaSForge code in their portfolios? Under what terms?
4. Is YOUTHs ready to fund (or find a sponsor for) legal review of a commercial or dual license?
5. If open-core: which features belong in the free core?

## Reversibility

- Moving from **private to public** is always possible later.
- Moving from **public to private** does not recall copies already taken; under MIT those copies stay usable, republishable and resellable forever.
- Changing the license applies to **new versions** only.

Because of this asymmetry, keeping the repository private while the license and business model are being decided keeps all three approaches open; publishing first closes the private option for every version already published.
