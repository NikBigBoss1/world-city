"""Creates data.js for World City from World Bank data.

GDP per person: NY.GDP.PCAP.KD (constant 2015 US dollars, so without inflation)
Population:     SP.POP.TOTL
Copy of the World Development Indicators: github.com/open-numbers
"""
import json
import pandas as pd

BASE = ("https://raw.githubusercontent.com/open-numbers/"
        "ddf--open_numbers--world_development_indicators/master/datapoints/"
        "ddf--datapoints--{}--by--geo--time.csv")
CODES = "https://raw.githubusercontent.com/datasets/country-codes/main/data/country-codes.csv"
FIRST, LAST, MIN_PEOPLE = 1960, 2025, 1_000_000
SHORT = {"BIH": "Bosnia and Herzegovina", "COD": "DR Congo", "COG": "Congo", "CIV": "Ivory Coast",
         "HKG": "Hong Kong", "MMR": "Myanmar", "PSE": "Palestine", "TUR": "Turkey", "CZE": "Czechia",
         "SWZ": "Eswatini", "USA": "United States", "GBR": "United Kingdom", "TTO": "Trinidad and Tobago",
         "LAO": "Laos", "SYR": "Syria"}


def load(name):
    df = pd.read_csv(BASE.format(name))
    df.columns = ["code", "year", "value"]
    df["code"] = df["code"].str.upper().replace({"KOS": "XKX"})
    return df.pivot(index="code", columns="year", values="value")


people, income = load("sp_pop_totl"), load("ny_gdp_pcap_kd")
codes = pd.read_csv(CODES, keep_default_na=False).set_index("ISO3166-1-Alpha-3")
years = list(range(FIRST, LAST + 1))
countries = []
for code in people.index[people[LAST] > MIN_PEOPLE]:
    if code == "XKX":
        name, region = "Kosovo", "Europe"
    elif code in codes.index:
        name, region = SHORT.get(code, codes.at[code, "CLDR display name"]), codes.at[code, "Region Name"]
    else:
        continue
    if code not in income.index:                       # North Korea: no GDP data
        print("no GDP data:", name)
        continue
    countries.append({
        "id": code, "name": name, "region": region,
        "people": [None if pd.isna(v) else round(v / 1000) for v in people.loc[code, years]],   # thousands
        "income": [None if pd.isna(v) else round(v) for v in income.loc[code, years]]})         # dollars
countries.sort(key=lambda c: c["name"])
assert {c["region"] for c in countries} == {"Africa", "Americas", "Asia", "Europe", "Oceania"}
with open("data.js", "w", encoding="utf-8") as file:
    file.write("// World Bank, World Development Indicators. Created by build_data.py\n")
    file.write("const DATA = " + json.dumps({"years": years, "countries": countries},
                                            ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(countries), "countries")
