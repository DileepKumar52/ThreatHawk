# 🛡️ ThreatHawk

> **A free browser-based cybersecurity platform combining practical security tools with educational cybersecurity guides.**

ThreatHawk is an open-source cybersecurity platform designed for students, security enthusiasts, SOC analysts, and cybersecurity professionals.

It combines practical browser-based security utilities with a dedicated **Cybersecurity Knowledge Hub**, allowing users to learn security concepts and apply them using related tools from the same platform.

🌐 **Live Platform:** https://threathawk.net

![ThreatHawk Dashboard](images/dashboard.png)

---

## ✨ About ThreatHawk

Cybersecurity analysis often requires switching between multiple websites, utilities, and reference materials.

ThreatHawk brings commonly used security analysis capabilities together into a single platform with a clean interface, practical workflows, and educational resources.

The platform currently provides tools for:

- Password security analysis
- Suspicious URL analysis
- Cryptographic hash identification
- Security log investigation
- IOC extraction
- Data encoding and decoding

Alongside the tools, the **ThreatHawk Knowledge Hub** explains the cybersecurity concepts behind them.

---

# 🚀 Platform Modules

## 🔐 Password Intelligence

Analyze password strength and understand the factors that influence password security.

### Features

- Password strength scoring
- Entropy analysis
- Crack-time estimation
- Password requirement validation
- Actionable security recommendations
- Secure password generator
- Local browser-based processing

![Password Intelligence](images/password-analysis.png)

---

## 🌐 URL Analyzer

Inspect suspicious URLs for structural anomalies, phishing indicators, and possible brand impersonation.

### Features

- URL structure validation
- Suspicious keyword detection
- Brand impersonation analysis
- Path and query analysis
- Risk assessment
- Security findings
- Google Safe Browsing integration

![URL Analyzer](images/url-analysis.png)

---

## 🔑 Hash Analyzer

Identify and validate common cryptographic hash formats individually or in batches.

### Supported Formats

- MD5
- SHA-1
- SHA-256
- SHA-512

### Features

- Automatic hash identification
- Multiple hash analysis
- File-based hash input
- Duplicate detection
- Occurrence counting
- Format validation
- TXT, JSON, CSV and PDF report exports
- Local browser-based processing

![Hash Analyzer](images/hash-analysis.png)

---

## 📄 Security Log Analyzer

Analyze security and authentication logs to identify suspicious activity and extract useful investigation data.

### Features

- CSV and JSON log analysis
- Severity classification
- Threat scoring
- IOC extraction
- IOC occurrence counting
- Live log search
- Severity filtering
- Incident summaries
- Security recommendations
- Exportable reports

### Threat Analysis

![Threat Analysis](images/log-analysis.png)

### IOC Detection

![IOC Detection](images/log-ioc-analysis.png)

---

## 🔄 Encoder & Decoder

Encode and decode commonly encountered data formats directly inside the browser.

### Supported Formats

- Base64
- Base64 URL
- URL Encoding
- HTML Entities
- Hexadecimal
- Binary
- ROT13

### Features

- Encode and decode operations
- UTF-8 support
- Character and byte counters
- Copy and paste controls
- Input/output swapping
- Downloadable output
- Local browser-based processing

![Encoder & Decoder](images/encoder-decoder.png)

---

# 📚 Cybersecurity Knowledge Hub

ThreatHawk also includes a dedicated educational section connecting cybersecurity concepts directly with practical tools.

The Knowledge Hub currently contains guides covering:

- 🔐 What Makes a Password Strong?
- 🔗 How to Check if a URL Is Safe
- #️⃣ MD5 vs SHA-1 vs SHA-256 vs SHA-512
- 📊 How to Read Security Logs
- 🔄 What Is Base64 Encoding?
- 🎯 What Are Indicators of Compromise (IOCs)?
- 🎣 What Is Phishing?

Each guide connects related concepts with relevant ThreatHawk tools, creating a simple workflow:

> **Learn the concept → Understand the indicators → Apply the knowledge using a practical tool**

Explore the Knowledge Hub:

https://threathawk.net/guides/

---

# ⚡ Platform Features

- Free browser-based cybersecurity tools
- No software installation required
- Responsive desktop and mobile interface
- Client-side processing where applicable
- Integrated cybersecurity learning resources
- Practical SOC and digital forensics concepts
- Cross-linked tools and educational guides
- Structured analysis results
- Report export capabilities
- Dark and light interface modes
- Privacy-focused design
- Open-source development

---

# 🔒 Privacy-Focused Processing

ThreatHawk is designed to perform supported analysis directly inside the user's browser whenever possible.

Tools such as the **Hash Analyzer** and **Encoder & Decoder** process submitted data locally rather than sending it to ThreatHawk servers.

This architecture helps users inspect data while minimizing unnecessary transmission of potentially sensitive information.

---

# 🛠️ Technology Stack

## Core Architecture

- **Application Framework:** [Astro](https://astro.build/) (Static Site Generation + Serverless Edge Endpoints)
- **Styling & Design System:** [Tailwind CSS v4](https://tailwindcss.com/) & Custom Dark/Light Cyberpunk Theme
- **Deployment Platform:** [Cloudflare Workers](https://workers.cloudflare.com/) (Edge Static Assets + V8 Isolates)
- **Local Tooling:** Wrangler CLI & Node.js test runner

## APIs & Integrations

- **Google Safe Browsing API v4:** Serverless reputation checking via edge worker (`/api/safe-browsing`)
- **Analytics & Observability:** Google Analytics 4 (`G-9595S5GKM8`), Microsoft Clarity (`xsgijywudn`)
- **Monetization & Partnerships:** Google AdSense (`ca-pub-2329858525106937`), Impact Verification

## Security Concepts

- Password entropy calculation & crack-time estimation
- URL heuristics, homograph detection, and brand impersonation analysis
- Multi-algorithm cryptographic hash identification (MD5, SHA-1, SHA-256, SHA-512, bcrypt, Argon2)
- High-volume security log parsing, IOC extraction & brute-force detection
- Multi-format encoding/decoding (Base64, Base64URL, Hex, URL, HTML, ROT13, JWT)

---

# 📂 Platform Structure

```text
ThreatHawk/
├── public/                 # Static assets copied directly to build output
│   ├── assets/             # Logos, open-graph cards, favicons
│   ├── tools/              # Sample test datasets (hashes, sample logs)
│   ├── ads.txt             # AdSense publisher verification
│   ├── robots.txt          # Crawler directives
│   ├── sitemap.xml         # XML search engine sitemap
│   └── site.webmanifest    # PWA web application manifest
│
├── src/
│   ├── components/         # Reusable Astro UI components (Header, Footer, SEO, Toast)
│   ├── layouts/            # BaseLayout with theme toggle, scripts, analytics
│   ├── pages/              # Astro routing (19 static routes + Cloudflare Workers API)
│   │   ├── api/            # Serverless edge endpoints (/api/safe-browsing.ts)
│   │   ├── guides/         # Educational cybersecurity guides
│   │   ├── tools/          # Interactive cybersecurity modules
│   │   ├── about.astro     # Informational & compliance pages
│   │   └── index.astro     # Platform landing page
│   ├── scripts/            # Client-side cybersecurity analyzers & utilities
│   │   ├── core.js         # Navigation, theme management, modal controller
│   │   └── tools/          # Isolated client-side tool implementations
│   └── styles/             # Global CSS & theme tokens (Tailwind v4)
│
├── tests/                  # Automated test suites (41 comprehensive tests)
├── astro.config.mjs        # Astro configuration with @astrojs/cloudflare
├── wrangler.jsonc          # Cloudflare Workers configuration
└── package.json            # Dependencies and npm scripts
```

---

# 🚀 Getting Started

### Prerequisites

- **Node.js**: `v22.23.4` or later
- **npm**: `v10.x` or later

### Installation

Clone the repository:

```bash
git clone https://github.com/DileepKumar52/ThreatHawk.git
cd ThreatHawk
npm install
```

### Local Development

Start the Astro development server:

```bash
npm run dev
```

Visit `http://localhost:4321` in your browser.

### Production Build

Compile static assets and the Cloudflare Workers server entrypoint:

```bash
npm run build
```

The output is generated into:
- `dist/client/`: Prerendered static pages and client assets
- `dist/server/`: Cloudflare Workers runtime bundle

### Cloudflare Workers Local Preview

Preview the production build locally under the actual Cloudflare Workers runtime (`workerd`):

```bash
npm run preview
```

Visit `http://localhost:8787` in your browser.

### Run Automated Tests

Execute the 41-test automated suite (validating tool algorithms, DOM accessibility, SEO, and API security):

```bash
npm test
```

### Environment Configuration (Optional)

To enable live Google Safe Browsing reputation lookups locally, copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Add your Google Safe Browsing API key:

```env
SAFE_BROWSING_API_KEY=your_google_safe_browsing_api_key_here
```

---

# ☁️ Cloudflare Workers Deployment

ThreatHawk is configured for seamless deployment to Cloudflare Workers using the official `@astrojs/cloudflare` adapter.

### 1. Authenticate with Cloudflare

```bash
npx wrangler login
```

### 2. Configure Google Safe Browsing as an Encrypted Secret

> [!IMPORTANT]
> The Google Safe Browsing API key must be configured strictly as an **encrypted Worker Secret**, **never** as a plain-text Variable or committed in `vars` / source files.

You can configure the encrypted secret using either Wrangler CLI or the Cloudflare Dashboard:

#### Method A: Using Wrangler CLI (Recommended)
```bash
npx wrangler secret put SAFE_BROWSING_API_KEY
```
When prompted, paste your Google Safe Browsing API key. Wrangler encrypts it and stores it in your Cloudflare account.

#### Method B: Using Cloudflare Dashboard
1. Go to **Workers & Pages** in your Cloudflare Dashboard and select the `threathawk` Worker.
2. Navigate to **Settings** > **Variables and Secrets**.
3. Under **Secrets** (do **not** use the plain-text *Variables* section), click **Add**.
4. Set **Variable name** to `SAFE_BROWSING_API_KEY`.
5. Paste your API key into the value field and click **Encrypt and Save**.
6. *If `SAFE_BROWSING_API_KEY` was previously added under the plain-text **Variables** section, delete it from there.*

### 3. Deploy to Cloudflare

```bash
npm run build
npx wrangler deploy
```

Static assets will be served directly from Cloudflare's global edge network, and serverless requests to `/api/safe-browsing` will execute on Cloudflare Workers edge isolates. Cloudflare bindings (such as `IMAGES` and `SESSION`) are automatically managed by `@astrojs/cloudflare`.

---

# 🎯 Roadmap

ThreatHawk is under active development.

Potential future modules include:

- WHOIS Lookup
- DNS Lookup
- IP Reputation Checker
- SSL Certificate Inspector
- Email Header Analyzer
- Threat Intelligence Lookup
- Malware Hash Lookup
- VirusTotal Integration
- YARA Rule Playground

The Cybersecurity Knowledge Hub will also continue expanding with practical guides connected to ThreatHawk's security tools.

---

# 🤝 Contributing

Contributions, ideas, bug reports, security improvements, and feature suggestions are welcome.

If you discover a bug or have an idea that could improve ThreatHawk, open an issue or submit a pull request.

For security-related reports, please use the Security Disclosure information available on the ThreatHawk website.

---

# 📄 License

This project is licensed under the **MIT License**.

---

# 👨‍💻 Author

**Dileep Kumar**

Creator and developer of ThreatHawk.

🌐 https://threathawk.net

💼 LinkedIn: https://www.linkedin.com/in/dileep5231/
