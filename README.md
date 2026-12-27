# World City: how many people, and how rich?

An interactive 3D chart. Every building is one of 158 countries, 1960 to 2025.
Click two buildings to compare them. The next click starts a new pair.

- Ground area = people
- Height = GDP per person
- Volume = GDP

## Try it on your computer

Open `index.html` in a browser. You do not need to install anything.

## Put it online with GitHub Pages (free, visitors need no login)

1. Log in to github.com and create a new **public** repository, for example `world-city`.
2. Click **uploading an existing file** and drag all files of this folder into the page. Upload the files, not the folder. Click **Commit changes**.
3. Open **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, and click **Save**.
4. Wait a few minutes. The page is at `https://YOUR-NAME.github.io/world-city/`.
5. Open the link in a private browser window to check that it works without a login.

## Files

| File | What it does |
|---|---|
| `index.html` | the page |
| `style.css` | colors and layout |
| `app.js` | the 3D city, the flat chart and the controls |
| `data.js` | the data |
| `three.bundle.js` | the 3D library three.js 0.188 (MIT license) |
| `build_data.py` | the script that created `data.js` (not needed for the page) |

## Data

World Bank, World Development Indicators:
GDP per person at constant 2015 US dollars (NY.GDP.PCAP.KD) and population (SP.POP.TOTL).
Copy from github.com/open-numbers/ddf--open_numbers--world_development_indicators, accessed 27 December 2026.

- Only countries with more than 1 million people in 2025. North Korea has no GDP data. Taiwan is not in the World Bank data.
- Countries without data for a year are shown as empty grey squares.
- Continents follow the list of the United Nations, so Turkey and Cyprus are in Asia.
- The dollars are not adjusted for different price levels between countries.
