# When is Australian grid electricity cleanest?

Sheridan College research for the CAAI Lab and CarbonSuite. This page shows hourly electricity generation and emissions for the six Australian regions, from 1 December 2025 to 30 November 2026 (2026), with a year on year comparison against 2025 (3 December 2024 to 30 November 2025).

Open the page at [afolabi-adesina-m.github.io/oe-grid-emissions-case-study](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/). It is a static site: all of the data is in the page, and it makes no calls to any service.

## Tabs

Use the menu on the left (along the top on a phone). Each tab has its own link.

- [Overview](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/#overview): all six regions, with cards, a ranking, the average day, wholesale price against emissions by hour, monthly intensity and fuel mix.
- [Comparison](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/#comparison): choose two regions and a month, with the year on year table.
- [Timing matters](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/#timing): the gap between the cleanest and dirtiest hour, a shift calculator (emissions avoided and wholesale cost saved by moving use between hours), hours above and below the annual average, and example load shapes.
- [Why interval data](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/#interval): estimated electricity charges and likely savings from published rates, with the emissions change for the same shift.
- [Data and method](https://afolabi-adesina-m.github.io/oe-grid-emissions-case-study/#method): sources, dates, limits and downloads.

## Electricity rate sources

Rates are for small business time of use plans, retrieved on 2 December 2026. All rates shown on the page include GST. They are an estimate using published rates, not a quote.

| Region | Source | Effective from |
| --- | --- | --- |
| New South Wales (Ausgrid), Queensland (Energex), South Australia (SA Power Networks) | Australian Energy Regulator Default Market Offer 2026 to 27, from the legal instrument F2026L00643 on legislation.gov.au (published including GST) | 1 July 2026 |
| Victoria (CitiPower) | Essential Services Commission, Victorian Default Offer 2026 to 27 (published including GST) | 1 July 2026 |
| Western Australia | Synergy Business Time of Use (R1) regulated tariff (published including GST) | 1 July 2026 |
| Tasmania | Aurora Energy Business Time of Use (Tariff 94) regulated standing offer (published including GST) | 1 July 2026 |
| New South Wales, Queensland, South Australia, Victoria | Retailer plans from the public Consumer Data Right energy plan data for Origin Energy, AGL, EnergyAustralia, Red Energy and Alinta Energy (published excluding GST, multiplied by 1.10 on the page) | Date shown for each plan |

Every rate, with its source link and dates, is in [assets/rates_sources.csv](assets/rates_sources.csv) and [assets/rates.json](assets/rates.json). No rate has been estimated or interpolated.

Limits: one reference network per region, public holidays are ignored, retail windows follow the local clock while the emissions hours use market time (no daylight saving), and plans with capacity (demand) charges or stepped usage blocks are left out. The full list is on the Data and method tab.

## Source of the wholesale prices

Hourly market prices for each region from [Open Electricity](https://openelectricity.org.au), API version 4, retrieved December 2026, under the same licence as the emissions data. Wholesale prices are what electricity is bought and sold for in the market, not retail rates. Two hours in Western Australia have no published price.

## Source of the emissions data

Data is from [Open Electricity](https://openelectricity.org.au) (openelectricity.org.au), API version 4, retrieved December 2026. Licensed under Creative Commons Attribution NonCommercial 4.0 (CC BY-NC 4.0) and used here for Sheridan College research for the CAAI Lab and CarbonSuite.
