# License options for SaaSForge by YOUTHs

**Audience:** YOUTHs leadership. **Seller-only — not shipped to buyers.** **This is not legal advice.** It explains, in plain terms, the practical consequences of three licensing models so YOUTHs can prepare a well-informed conversation with a lawyer. Licensing law differs between countries, and the exact wording of a license matters more than its name.

**No decision has been made.** The current `LICENSE` is the **MIT License**, copyright "YOUTHs (Youth Opportunities United Through Human Skills)". It stays in place until YOUTHs leadership decides otherwise. Whatever is chosen, third-party packages keep their own licenses (`THIRD_PARTY_LICENSES.md`); the SaaSForge license covers only YOUTHs' own code.

## The two things a buyer can do with a starter kit

A license can treat these differently, and the difference decides whether SaaSForge can be sold for long:

1. **Build a product with it** — modify the code and run it as their own SaaS, or deliver it to a client. This is what customers pay for; every option below allows it.
2. **Pass the kit itself on** — publish the source, give it to other developers, or sell it (as is or lightly modified) as a competing starter kit.

## Summary

| Question                                         | MIT                                   | Commercial Source License                                                     | Dual license (e.g. AGPL-3.0 + commercial)                                                                    |
| ------------------------------------------------ | ------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Can customers use and modify it?                 | Yes                                   | Yes, if the license grants it (it should, plainly)                            | Yes, under either license                                                                                    |
| Can SaaS companies run a product built on it?    | Yes, with no source-disclosure duty   | Yes, within the scope YOUTHs defines (per developer, per project, unlimited…) | Commercial license: yes. AGPL: yes, but users of the network service must be able to get the modified source |
| Can they build products for clients (agencies)?  | Yes                                   | Only if the license says so (often a separate tier)                           | Commercial: as defined. AGPL: yes, and the source obligations pass to the client                             |
| Can they redistribute the source?                | **Yes — to anyone, free or paid**     | No, except inside an end product (typical wording)                            | AGPL copy: yes, but it must stay AGPL. Commercial copy: as defined                                           |
| Can they resell the kit as a starter/template?   | **Yes**, keeping the copyright notice | No (typical wording)                                                          | AGPL copy: technically yes, but it must stay AGPL, which makes closed resale unattractive                    |
| Can YOUTHs act against a public copy of the kit? | No legal basis                        | Yes (license breach and copyright)                                            | Only for copies taken under the commercial license                                                           |
| Effort for buyers' legal review                  | Lowest — MIT is widely pre-approved   | Medium — they must read YOUTHs' terms                                         | Highest — two licenses; some companies ban AGPL outright                                                     |
| Effort for YOUTHs                                | Lowest — already in place             | A license text must be written and maintained (legal help, which costs money) | Two licenses to maintain, contributor agreements, and checking who uses which                                |

## MIT License (current)

Anyone who receives the code may use, copy, modify, merge, publish, distribute, sublicense and sell it, provided the copyright notice and license text stay with it. There is no warranty.

- **What customers can do:** everything — build SaaS products, deliver client work, fork, publish, resell.
- **Redistribution:** allowed, to anyone, for free or for money.
- **Resale:** allowed, including reselling the kit itself as a competing product, as long as the YOUTHs copyright notice is kept.
- **SaaS companies:** can use it without any obligation to publish their own code. MIT is the easiest license for a company's legal team to approve.
- **Effect on a commercial product:** nothing stops one buyer from publishing the whole kit on GitHub. YOUTHs would be selling convenience, updates, support, documentation and trust — not exclusive access to the code. Price and packaging should assume the code may become public.
- **Fits YOUTHs if:** SaaSForge is mainly a showcase and portfolio piece, a learning resource, or the free base of an open-core model (see `REPOSITORY_STRATEGY.md`).

## Commercial Source License

A license text YOUTHs writes (with legal help) that gives buyers the source code with specific rights. This is how most paid starter kits are licensed. Typical terms:

- **Grant:** use and modify the code to build end products, including commercial SaaS products — for yourself, or for clients in an agency tier.
- **Restriction:** the source must not be redistributed, published, sublicensed or resold _as a starter kit, template, boilerplate or code library_, modified or not. Distribution is allowed only as part of an end product.
- **Scope:** per developer, per team or per company; a number of projects or unlimited.
- **Updates:** access to new versions for a defined period or major version.
- **Warranty and liability:** disclaimed, as in MIT — important for code that handles authentication and payments.

Practical consequences:

- **What customers can do:** build and run their products, and modify the code freely for that purpose. The license should say so plainly, or buyers will hesitate.
- **Redistribution:** not allowed outside end products. Buyers cannot open-source their fork of the kit unless the license makes an explicit exception (for example for open-source end products).
- **Resale:** not allowed.
- **SaaS companies:** can use it, with no source-disclosure duty. Their legal team has to review YOUTHs' terms, which adds some friction.
- **Effect on a commercial product:** protects the ability to keep selling. Enforcement still costs time and money; in practice the license mostly deters honest buyers and gives YOUTHs grounds for takedown requests to code-hosting platforms.
- **Changing from MIT:** code already delivered under MIT stays under MIT for everyone who received it. A new license applies only to new versions.
- **Housekeeping if chosen:** replace `LICENSE`; change `"license"` in `package.json` (for example to `"SEE LICENSE IN LICENSE"`); update `brand.license` in `src/lib/config/brand.ts`, the README "License" section and the landing-page FAQ and pricing card.
- **Note on names:** "Commercial Source License" is a description, not a standard license. Source-available licenses of this kind are not open-source licenses, so the product should not be called "open source" under this model.

## Dual license

The same code offered under two licenses, and each user chooses one. Common patterns:

- **AGPL-3.0 + commercial:** anyone may use SaaSForge for free under the AGPL, which requires that users interacting with a modified version over a network can get its source code. Companies that do not want to publish their SaaS source buy the commercial license. "Running a closed SaaS" becomes the reason to pay.
- **Older versions MIT, newest version commercial:** keeps goodwill and a public presence while the current release is paid.

Practical consequences:

- **What customers can do:** build and run SaaS products under either license. Under the AGPL they must offer the source of their modified application to its users — unacceptable for most commercial SaaS companies, which is the point.
- **Redistribution:** allowed for AGPL copies (they must stay AGPL); restricted for commercial copies.
- **Resale:** closed resale is effectively blocked; AGPL resale is possible but unattractive.
- **SaaS companies:** will almost always need the commercial license. Some companies forbid AGPL code entirely and may not even evaluate the free version.
- **Effect on a commercial product:** can combine community visibility with revenue, but YOUTHs must own all the code (or have contributor agreements from every contributor, including YOUTHs members) to offer it under two licenses, and must track which license each company uses.
- **For a starter kit specifically:** works best when the free version builds a community and brand. It is weaker when the main value is "save me weeks of work", because those buyers pay either way.

## YOUTHs-specific considerations

- **Mission and visibility.** YOUTHs exists to give young people real-project experience and opportunities. A public codebase (MIT or AGPL) gives members portfolio value and gives YOUTHs visibility. A closed commercial license maximizes sale value but shows less publicly. `REPOSITORY_STRATEGY.md` discusses this trade-off.
- **Budget.** YOUTHs has no organizational budget at the moment. Writing a custom commercial license, obtaining legal review and enforcing it all cost money; MIT costs nothing to keep.
- **Who owns the code.** A license can only be granted by whoever holds the rights. If SaaSForge was written by individual members, YOUTHs should confirm — with a lawyer — whether those rights need to be transferred to YOUTHs (or to its seller of record) before YOUTHs can sell or relicense the code. This matters for all three options, and especially for dual licensing.
- **Contribution and reward.** If members who build SaaSForge are to share in revenue, that arrangement is separate from the code license and should be written down before sales start.
- **Names and logos.** The code license and the use of the "YOUTHs" and "SaaSForge" names and logos are separate questions. Ask the lawyer whether a trademark notice or policy is needed.

## Questions to settle with a lawyer

1. Is YOUTHs a legal person that can hold copyright and sign licenses where it operates? If not, who holds the rights and sells the product?
2. Do the contributors' rights need to be assigned to the seller?
3. Does YOUTHs accept that the kit may become publicly available (MIT), or does it need a restriction on redistribution (commercial or dual)?
4. Who is a licensee — an individual developer, a team, a company? Are client projects (agencies) included or a separate tier? Is there a student or education license?
5. Can buyers publish an open-source end product that contains kit code?
6. How long do license holders get updates, and is that promise in the license or only in the sales terms?
7. Which law governs the license, and is the warranty and liability disclaimer valid there?
