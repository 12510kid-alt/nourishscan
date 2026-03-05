import { useState, useRef, useCallback, useEffect } from "react";

// ─────────────────────────────────────────────────────────────────────────────
//  AI SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are a world-class holistic nutrition expert, food safety scientist, and wellness coach.
Analyze the food or beverage provided and respond ONLY with a valid JSON object.
No preamble, no markdown fences, just raw JSON.

{
  "foodName": "Exact name of the food/beverage",
  "brand": "Brand name if known, else null",
  "description": "Warm, 1-sentence description",
  "overallSafety": "safe | mixed | concerning",
  "overallScore": 85,
  "healthSummary": "2-3 warm empowering sentences about the overall health impact",
  "ingredients": [
    {
      "name": "Ingredient name",
      "category": "preservative | sweetener | additive | natural | allergen | nutrient",
      "harmLevel": "safe | caution | harmful",
      "harmReason": "Clear helpful explanation.",
      "foundIn": ["Other product 1", "Other product 2", "Other product 3"],
      "emoji": "single relevant emoji",
      "gutImpact": "positive | neutral | negative",
      "allergenFlag": true
    }
  ],
  "healthFocusInsights": {
    "gut": "1 sentence about gut/digestion impact",
    "allergies": "List any allergens or say No common allergens detected",
    "weight": "1 sentence about weight management impact",
    "mentalClarity": "1 sentence about brain/energy impact",
    "kidsFamily": "Is this suitable for children? Any concerns?"
  },
  "holisticAlternatives": [
    {
      "name": "Better food/drink name",
      "reason": "Why it is a superior choice",
      "benefit": "Primary health benefit",
      "emoji": "emoji",
      "category": "gut | allergy | weight | energy | kids"
    }
  ],
  "mealPlanIdea": "One creative healthy meal idea",
  "holisticTip": "One warm actionable holistic living tip",
  "dietitianNote": "A professional note a dietitian might give about this food"
}`;

// ─────────────────────────────────────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const SAFETY = {
  safe:      { bg:"#f0fdf4", border:"#22c55e", text:"#14532d", badge:"#dcfce7", badgeText:"#15803d", label:"✅ Safe" },
  caution:   { bg:"#fffbeb", border:"#f59e0b", text:"#78350f", badge:"#fef3c7", badgeText:"#b45309", label:"⚠️ Caution" },
  harmful:   { bg:"#fff1f2", border:"#f43f5e", text:"#881337", badge:"#ffe4e6", badgeText:"#be123c", label:"🚨 Harmful" },
};

const OVERALL = {
  safe:       { gradient:"linear-gradient(135deg,#d1fae5,#a7f3d0)", border:"#22c55e", emoji:"🌿", label:"Looks Great!" },
  mixed:      { gradient:"linear-gradient(135deg,#fef9c3,#fde68a)", border:"#f59e0b", emoji:"⚖️", label:"Mixed Results" },
  concerning: { gradient:"linear-gradient(135deg,#ffe4e6,#fecdd3)", border:"#f43f5e", emoji:"⚠️", label:"Use Caution" },
};

const FOCUS = {
  gut:          { icon:"🦠", label:"Gut Health" },
  allergies:    { icon:"🌾", label:"Allergens" },
  weight:       { icon:"⚖️", label:"Weight" },
  mentalClarity:{ icon:"🧠", label:"Energy & Mind" },
  kidsFamily:   { icon:"👶", label:"Kids Safe?" },
};

const TABS       = ["ingredients","insights","alternatives","meal"];
const TAB_LABELS = { ingredients:"🧪 Ingredients", insights:"💡 Insights", alternatives:"🌿 Better Choices", meal:"🍽️ Meal Plan" };
const FREE_LIMIT = 3;
const HIST_KEY   = "nourishscan_history_v2";

// ─────────────────────────────────────────────────────────────────────────────
//  LOCAL-STORAGE HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const loadHistory = () => {
  try { const r = localStorage.getItem(HIST_KEY); return r ? JSON.parse(r) : []; }
  catch { return []; }
};
const saveHistory = (items) => {
  try { localStorage.setItem(HIST_KEY, JSON.stringify(items)); } catch {}
};

// ─────────────────────────────────────────────────────────────────────────────
//  ROOT COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function NourishScan() {
  const [screen,       setScreen]       = useState("home");   // home | app | paywall | pricing
  const [mode,         setMode]         = useState("photo");  // photo | search | barcode
  const [image,        setImage]        = useState(null);
  const [imageB64,     setImageB64]     = useState(null);
  const [searchQ,      setSearchQ]      = useState("");
  const [barcodeNum,   setBarcodeNum]   = useState("");
  const [analysis,     setAnalysis]     = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);
  const [tab,          setTab]          = useState("ingredients");
  const [dragOver,     setDragOver]     = useState(false);
  const [scansUsed,    setScansUsed]    = useState(0);
  const [isPro,        setIsPro]        = useState(false);
  const [openIng,      setOpenIng]      = useState(null);
  const [history,      setHistory]      = useState(loadHistory);
  const [showHistory,  setShowHistory]  = useState(false);
  const [camActive,    setCamActive]    = useState(false);

  const fileRef   = useRef(null);
  const videoRef  = useRef(null);
  const streamRef = useRef(null);

  // cleanup camera on unmount
  useEffect(() => () => stopCam(), []);

  // ── file helpers
  const processFile = useCallback((file) => {
    if (!file?.type.startsWith("image/")) return;
    setImage(URL.createObjectURL(file));
    setAnalysis(null); setError(null);
    const r = new FileReader();
    r.onload = (e) => setImageB64(e.target.result.split(",")[1]);
    r.readAsDataURL(file);
  }, []);

  // ── history
  const pushHistory = (result, source) => {
    const entry = {
      id: Date.now(),
      date: new Date().toLocaleDateString("en-US",{ month:"short", day:"numeric", year:"numeric" }),
      time: new Date().toLocaleTimeString("en-US",{ hour:"2-digit", minute:"2-digit" }),
      foodName: result.foodName,
      brand:    result.brand,
      overallSafety: result.overallSafety,
      overallScore:  result.overallScore,
      source,
      fullResult: result,
    };
    const updated = [entry, ...history].slice(0, isPro ? 99999 : 10);
    setHistory(updated);
    saveHistory(updated);
  };

  // ── core analysis
  const analyze = async (promptOverride = null) => {
    if (!isPro && scansUsed >= FREE_LIMIT) { setScreen("paywall"); return; }
    setLoading(true); setError(null); setAnalysis(null);
    try {
      const userContent = promptOverride
        ? [{ type:"text", text: promptOverride }]
        : imageB64
        ? [
            { type:"image", source:{ type:"base64", media_type:"image/jpeg", data: imageB64 }},
            { type:"text",  text:"Analyze this food or beverage thoroughly." },
          ]
        : null;
      if (!userContent) throw new Error("no input");

      const res  = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST",
        headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({
          model:"claude-sonnet-4-20250514",
          max_tokens: 1800,
          system: SYSTEM_PROMPT,
          messages:[{ role:"user", content: userContent }],
        }),
      });
      const data = await res.json();
      const raw  = data.content?.map(b => b.text || "").join("") || "";
      const m    = raw.match(/\{[\s\S]*\}/);
      if (!m) throw new Error("parse fail");
      const result = JSON.parse(m[0]);
      setAnalysis(result);
      setScansUsed(n => n + 1);
      setTab("ingredients");
      const src = promptOverride
        ? (barcodeNum ? `barcode:${barcodeNum}` : `search:${searchQ}`)
        : "photo";
      pushHistory(result, src);
    } catch {
      setError("Couldn't analyze that. Please try again with a clearer image or more specific name!");
    } finally { setLoading(false); }
  };

  const handleSearch  = () => { if (searchQ.trim())   analyze(`Analyze in detail: "${searchQ}". Give full ingredient breakdown, safety ratings, insights and holistic alternatives.`); };
  const handleBarcode = () => { if (barcodeNum.trim()) analyze(`Barcode/UPC: ${barcodeNum}. Identify the product and provide full nutritional, ingredient safety and holistic analysis.`); };

  // ── camera
  const startCam = async () => {
    setCamActive(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:"environment" } });
      streamRef.current = s;
      if (videoRef.current) videoRef.current.srcObject = s;
    } catch { setError("Camera access denied — please enter the barcode number manually."); setCamActive(false); }
  };
  const stopCam = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    setCamActive(false);
  };

  // ── reset
  const reset = () => {
    setImage(null); setImageB64(null); setAnalysis(null);
    setError(null); setSearchQ(""); setBarcodeNum(""); stopCam();
  };

  // ── screen routing
  if (screen === "pricing") return (
    <PricingScreen isPro={isPro}
      onUpgrade={() => { setIsPro(true); setScreen("app"); }}
      onBack={()    => setScreen(analysis ? "app" : "home")} />
  );
  if (screen === "paywall") return (
    <PaywallScreen
      onUpgrade={() => { setIsPro(true); setScreen("app"); }}
      onBack={()    => setScreen("app")} />
  );
  if (screen === "home") return (
    <HomeScreen
      onStart={()   => setScreen("app")}
      onPricing={()  => setScreen("pricing")} />
  );

  // ── main app screen
  return (
    <div style={S.page}>
      <Blobs />
      <div style={S.wrap}>

        {/* ── NAV ── */}
        <nav style={S.nav}>
          <span style={S.navLogo} onClick={() => { reset(); setShowHistory(false); }}>
            🌱 NourishScan
          </span>
          <div style={S.navRight}>
            <button style={S.navHistBtn}
              onClick={() => { setShowHistory(!showHistory); setAnalysis(null); reset(); }}>
              📋 History
            </button>
            {isPro
              ? <span style={S.proBadge}>✨ Pro</span>
              : <span style={S.freeBadge}>{Math.max(0, FREE_LIMIT - scansUsed)} free left</span>}
            <button style={S.navUpgradeBtn} onClick={() => setScreen("pricing")}>
              {isPro ? "My Plan" : "Upgrade $9.99"}
            </button>
          </div>
        </nav>

        {/* ── HISTORY ── */}
        {showHistory && !analysis && (
          <HistoryScreen
            history={history} isPro={isPro}
            onSelect={(e) => { setAnalysis(e.fullResult); setShowHistory(false); setTab("ingredients"); }}
            onClear={()   => { setHistory([]); saveHistory([]); }}
            onUpgrade={()  => setScreen("paywall")} />
        )}

        {/* ── INPUT AREA ── */}
        {!showHistory && !analysis && (
          <>
            {/* mode selector */}
            <div style={S.modeTabs}>
              {[
                { id:"photo",   icon:"📸", label:"Photo Scan" },
                { id:"search",  icon:"🔍", label:"Search Product" },
                { id:"barcode", icon:"📊", label:"Barcode" },
              ].map(m => (
                <button key={m.id}
                  style={{ ...S.modeTab, ...(mode === m.id ? S.modeTabOn : {}) }}
                  onClick={() => { setMode(m.id); setError(null); if (m.id !== "barcode") stopCam(); }}>
                  <span style={S.modeIcon}>{m.icon}</span>
                  <span style={{ ...S.modeLabel, color: mode === m.id ? "#fff" : "#1a3d2b" }}>{m.label}</span>
                </button>
              ))}
            </div>

            {/* ── PHOTO ── */}
            {mode === "photo" && (
              <div
                style={{ ...S.dropZone, ...(dragOver ? S.dropZoneHover : {}) }}
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={e => { e.preventDefault(); setDragOver(false); processFile(e.dataTransfer.files[0]); }}
                onClick={() => !image && fileRef.current?.click()}>
                <input ref={fileRef} type="file" accept="image/*" capture="environment"
                  style={{ display:"none" }} onChange={e => processFile(e.target.files[0])} />
                {image ? (
                  <div style={{ position:"relative" }}>
                    <img src={image} alt="food" style={S.previewImg} />
                    <div style={S.imgOverlay}>
                      <span style={S.changePhotoBtn}
                        onClick={e => { e.stopPropagation(); fileRef.current?.click(); }}>
                        📷 Change Photo
                      </span>
                    </div>
                  </div>
                ) : (
                  <div style={S.dropInner}>
                    <div style={S.dropEmoji}>📸</div>
                    <p style={S.dropTitle}>Photo your food or drink</p>
                    <p style={S.dropSub}>Drag & drop · tap to browse · or use camera</p>
                    <span style={S.dropPill}>JPG · PNG · HEIC · WEBP</span>
                  </div>
                )}
              </div>
            )}

            {/* ── SEARCH ── */}
            {mode === "search" && (
              <div style={S.inputCard}>
                <div style={S.inputCardIcon}>🔍</div>
                <h2 style={S.inputCardTitle}>Search Any Product</h2>
                <p style={S.inputCardSub}>Type any food, drink, brand or product name</p>
                <div style={S.searchWrap}>
                  <input
                    style={S.searchInput}
                    placeholder="e.g. Doritos, Red Bull, Chobani Yogurt..."
                    value={searchQ}
                    onChange={e => setSearchQ(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleSearch()}
                    autoFocus />
                  {searchQ && (
                    <button style={S.clearBtn} onClick={() => setSearchQ("")}>✕</button>
                  )}
                </div>
                <div style={S.chips}>
                  {["Doritos Nacho Cheese","Red Bull","Chobani Greek Yogurt","Kraft Mac & Cheese","Oat Milk Barista","Lunchables"].map((s,i) => (
                    <button key={i} style={S.chip} onClick={() => setSearchQ(s)}>{s}</button>
                  ))}
                </div>
                {searchQ.trim() && (
                  <button style={S.bigBtn} onClick={handleSearch} disabled={loading}>
                    🔍 Analyze "{searchQ}"
                  </button>
                )}
              </div>
            )}

            {/* ── BARCODE ── */}
            {mode === "barcode" && (
              <div style={S.inputCard}>
                <div style={S.inputCardIcon}>📊</div>
                <h2 style={S.inputCardTitle}>Scan a Barcode</h2>
                <p style={S.inputCardSub}>Use your camera or type the number manually</p>

                {camActive ? (
                  <div style={S.camWrap}>
                    <video ref={videoRef} autoPlay playsInline muted style={S.camVideo} />
                    <div style={S.camOverlay}>
                      <div style={S.scanLine} />
                      {/* corner brackets */}
                      {[
                        { top:0, left:0 },
                        { top:0, right:0, borderLeft:"none", borderRight:"3px solid #22c55e" },
                        { bottom:0, left:0, borderTop:"none", borderBottom:"3px solid #22c55e" },
                        { bottom:0, right:0, borderTop:"none", borderLeft:"none", borderRight:"3px solid #22c55e", borderBottom:"3px solid #22c55e" },
                      ].map((st,i) => (
                        <div key={i} style={{ position:"absolute", width:22, height:22,
                          borderTop: st.borderTop !== undefined ? st.borderTop : "3px solid #22c55e",
                          borderLeft: st.borderLeft !== undefined ? st.borderLeft : "3px solid #22c55e",
                          borderRight: st.borderRight || "none",
                          borderBottom: st.borderBottom || "none",
                          ...st, width:undefined, height:undefined,
                          width:"22px", height:"22px" }} />
                      ))}
                    </div>
                    <p style={S.camHint}>Point camera at barcode</p>
                    <button style={S.camCancelBtn} onClick={stopCam}>✕ Cancel</button>
                  </div>
                ) : (
                  <button style={S.camOpenBtn} onClick={startCam}>📷 Open Camera to Scan</button>
                )}

                <div style={S.orRow}><span style={S.orLabel}>or enter manually</span></div>

                <div style={S.barcodeInputWrap}>
                  <span style={S.barcodeLines}>||||||</span>
                  <input
                    style={S.barcodeInput}
                    placeholder="Enter barcode number (UPC / EAN)"
                    value={barcodeNum}
                    onChange={e => setBarcodeNum(e.target.value.replace(/\D/g,""))}
                    onKeyDown={e => e.key === "Enter" && handleBarcode()}
                    inputMode="numeric" />
                </div>

                <div style={S.chips}>
                  <span style={S.chipLabel}>Try examples: </span>
                  {[["049000028911","Coca-Cola"],["028400090315","Lay's Classic"],["021130126026","Cheerios"]].map(([code,name],i) => (
                    <button key={i} style={S.chip} onClick={() => setBarcodeNum(code)}>{name}</button>
                  ))}
                </div>

                {barcodeNum.length >= 6 && (
                  <button style={S.bigBtn} onClick={handleBarcode} disabled={loading}>
                    📊 Analyze Barcode {barcodeNum}
                  </button>
                )}
              </div>
            )}

            {/* error */}
            {error && <div style={S.errorBox}>😕 {error}</div>}

            {/* photo analyze button */}
            {mode === "photo" && imageB64 && !loading && (
              <button style={S.bigBtn} onClick={() => analyze()}>
                🔍 Analyze My Food
                {!isPro && scansUsed >= FREE_LIMIT - 1 &&
                  <span style={{ fontSize:"12px", opacity:0.7 }}> · Last free scan</span>}
              </button>
            )}

            {loading && <LoadingCard />}
          </>
        )}

        {/* ── RESULTS ── */}
        {analysis && !showHistory && (
          <Results
            analysis={analysis} image={image}
            tab={tab} setTab={setTab}
            isPro={isPro} openIng={openIng} setOpenIng={setOpenIng}
            onReset={reset}
            onUpgrade={() => setScreen("paywall")} />
        )}

        <p style={S.footer}>NourishScan · Made with 💚 for your wellness journey</p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  HOME SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function HomeScreen({ onStart, onPricing }) {
  const features = [
    { emoji:"📸", title:"Photo Scan",        desc:"Snap any food or drink for instant AI analysis." },
    { emoji:"🔍", title:"Product Search",    desc:"Search any brand or product by name — no photo needed." },
    { emoji:"📊", title:"Barcode Scanner",   desc:"Scan a barcode with your camera or type the number." },
    { emoji:"📋", title:"Scan History",      desc:"Every scan saved. Review and track your diet over time." },
    { emoji:"⚠️", title:"Safety Ratings",    desc:"Know exactly which ingredients are harmful and why." },
    { emoji:"🌿", title:"Better Choices",    desc:"Holistic alternatives tailored to your health goals." },
  ];
  return (
    <div style={S.page}>
      <Blobs />
      <div style={S.wrap}>
        <div style={S.hero}>
          <span style={S.heroEmoji}>🌱</span>
          <h1 style={S.heroTitle}>NourishScan</h1>
          <p style={S.heroTag}>Know exactly what you're eating.<br />Scan · Search · Barcode — your choice.</p>
          <button style={S.heroBtn} onClick={onStart}>Get Started — It's Free</button>
          <p style={S.heroNote}>3 free scans · No credit card needed</p>
        </div>
        <div style={S.featureGrid}>
          {features.map((f,i) => (
            <div key={i} style={S.featureCard}>
              <span style={S.featureEmoji}>{f.emoji}</span>
              <h3 style={S.featureTitle}>{f.title}</h3>
              <p style={S.featureDesc}>{f.desc}</p>
            </div>
          ))}
        </div>
        <div style={S.socialCard}>
          <p style={S.socialLine}>⭐️⭐️⭐️⭐️⭐️ &nbsp;"Finally an app that explains what I'm actually eating."</p>
          <p style={S.socialLine}>💚 &nbsp;"My kids have allergies — this app changed our family's life."</p>
        </div>
        <button style={S.pricingLink} onClick={onPricing}>View Plans & Pricing →</button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  HISTORY SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function HistoryScreen({ history, isPro, onSelect, onClear, onUpgrade }) {
  const scoreColor = s => s >= 75 ? "#22c55e" : s >= 50 ? "#f59e0b" : "#f43f5e";
  const srcIcon    = s => s?.startsWith("barcode") ? "📊" : s?.startsWith("search") ? "🔍" : "📸";
  return (
    <div>
      <div style={S.histHead}>
        <div>
          <h2 style={S.histTitle}>📋 Scan History</h2>
          <p style={S.histSub}>{history.length} scans saved{isPro ? "" : " · Free plan: last 10"}</p>
        </div>
        {history.length > 0 && (
          <button style={S.histClearBtn}
            onClick={() => { if (window.confirm("Clear all history?")) onClear(); }}>
            🗑 Clear All
          </button>
        )}
      </div>

      {!isPro && (
        <div style={S.histProBanner}>
          <span style={{ color:"#fff", fontSize:"13px", fontWeight:600 }}>✨ Upgrade to Pro for unlimited history</span>
          <button style={S.histProBtn} onClick={onUpgrade}>Upgrade</button>
        </div>
      )}

      {history.length === 0 ? (
        <div style={S.histEmpty}>
          <div style={{ fontSize:"48px", marginBottom:"12px" }}>🌿</div>
          <p style={{ color:"#4a7c5c", fontWeight:700, fontSize:"15px" }}>No scans yet</p>
          <p style={{ color:"#9ca3af", fontSize:"13px", marginTop:"4px" }}>Your history will appear here after your first scan</p>
        </div>
      ) : (
        <div style={S.histList}>
          {history.map(entry => (
            <div key={entry.id} style={S.histCard} onClick={() => onSelect(entry)}>
              <span style={S.histSrcIcon}>{srcIcon(entry.source)}</span>
              <div style={{ flex:1 }}>
                <p style={S.histFoodName}>{entry.foodName}</p>
                {entry.brand && <p style={S.histBrand}>{entry.brand}</p>}
                <p style={S.histDate}>{entry.date} · {entry.time}</p>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:"6px" }}>
                <span style={{ ...S.histScore, color: scoreColor(entry.overallScore) }}>
                  {entry.overallScore}
                </span>
                <span style={S.histArrow}>›</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  RESULTS
// ─────────────────────────────────────────────────────────────────────────────
function Results({ analysis, image, tab, setTab, isPro, openIng, setOpenIng, onReset, onUpgrade }) {
  const ov    = OVERALL[analysis.overallSafety] || OVERALL.safe;
  const score = analysis.overallScore || 70;
  const scoreColor = score >= 75 ? "#22c55e" : score >= 50 ? "#f59e0b" : "#f43f5e";

  return (
    <div>
      {/* overall card */}
      <div style={{ ...S.overallCard, background:ov.gradient, borderColor:ov.border }}>
        <div style={S.overallRow}>
          {image && <img src={image} alt="" style={S.overallThumb} />}
          <div style={{ flex:1 }}>
            <span style={S.overallBadge}>{ov.emoji} {ov.label}</span>
            <h2 style={S.overallName}>{analysis.foodName}</h2>
            {analysis.brand && <p style={S.overallBrand}>{analysis.brand}</p>}
            <p style={S.overallDesc}>{analysis.description}</p>
          </div>
          <div style={S.scoreBox}>
            <span style={{ ...S.scoreNum, color:scoreColor }}>{score}</span>
            <span style={S.scoreOf}>/ 100</span>
          </div>
        </div>
        <p style={S.overallSummary}>{analysis.healthSummary}</p>
      </div>

      {/* tabs */}
      <div style={S.tabRow}>
        {TABS.map(t => (
          <button key={t}
            style={{ ...S.tabBtn, ...(tab === t ? S.tabBtnOn : {}) }}
            onClick={() => setTab(t)}>
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {/* ── INGREDIENTS TAB ── */}
      {tab === "ingredients" && (
        <div style={S.list}>
          {analysis.ingredients?.map((ing, i) => {
            const c    = SAFETY[ing.harmLevel] || SAFETY.safe;
            const open = openIng === i;
            return (
              <div key={i}
                style={{ ...S.ingCard, background:c.bg, borderLeft:`4px solid ${c.border}` }}
                onClick={() => setOpenIng(open ? null : i)}>
                <div style={S.ingRow}>
                  <span style={S.ingEmoji}>{ing.emoji}</span>
                  <div style={{ flex:1 }}>
                    <div style={S.ingNameRow}>
                      <span style={S.ingName}>{ing.name}</span>
                      {ing.allergenFlag && <span style={S.allergenBadge}>🌾 Allergen</span>}
                    </div>
                    <span style={{ ...S.harmBadge, background:c.badge, color:c.badgeText }}>{c.label}</span>
                  </div>
                  <span style={S.chevron}>{open ? "▲" : "▼"}</span>
                </div>
                {open && (
                  <div style={S.ingDetail}>
                    <p style={{ color:c.text, fontSize:"13px", lineHeight:1.65, marginBottom:"10px" }}>
                      {ing.harmReason}
                    </p>
                    <div style={S.ingMetaRow}>
                      <span style={S.metaChip}>🦠 Gut: {ing.gutImpact}</span>
                      <span style={S.metaChip}>📦 {ing.category}</span>
                    </div>
                    {ing.foundIn?.length > 0 && (
                      <div style={{ marginTop:"10px" }}>
                        <p style={S.foundLabel}>Also found in:</p>
                        <div style={S.tagRow}>
                          {ing.foundIn.map((f,j) => <span key={j} style={S.tag}>{f}</span>)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── INSIGHTS TAB ── */}
      {tab === "insights" && (
        <div style={S.list}>
          {Object.entries(analysis.healthFocusInsights || {}).map(([key, val]) => (
            <div key={key} style={S.insightCard}>
              <div style={S.insightHead}>
                <span style={S.insightIcon}>{FOCUS[key]?.icon}</span>
                <span style={S.insightLabel}>{FOCUS[key]?.label}</span>
              </div>
              <p style={S.insightText}>{val}</p>
            </div>
          ))}
          {analysis.dietitianNote && (
            <div style={S.dietCard}>
              <p style={S.dietHead}>👨‍⚕️ Dietitian's Note</p>
              <p style={S.dietText}>{analysis.dietitianNote}</p>
              {!isPro && (
                <button style={S.referralBtn} onClick={onUpgrade}>
                  Connect with a Real Dietitian →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── ALTERNATIVES TAB ── */}
      {tab === "alternatives" && (
        <>
          <div style={S.altGrid}>
            {analysis.holisticAlternatives?.map((alt, i) => (
              <div key={i} style={S.altCard}>
                <div style={S.altEmoji}>{alt.emoji}</div>
                <h3 style={S.altName}>{alt.name}</h3>
                <p style={S.altReason}>{alt.reason}</p>
                <div style={S.altBenefit}>{alt.benefit}</div>
              </div>
            ))}
          </div>
          {analysis.holisticTip && (
            <div style={S.tipCard}>
              <span style={{ fontSize:"22px" }}>💚</span>
              <p style={S.tipText}><b>Holistic Tip: </b>{analysis.holisticTip}</p>
            </div>
          )}
        </>
      )}

      {/* ── MEAL PLAN TAB ── */}
      {tab === "meal" && (
        isPro ? (
          <div style={S.mealCard}>
            <p style={S.mealHead}>🍽️ AI Meal Idea</p>
            <p style={S.mealText}>{analysis.mealPlanIdea}</p>
            <div style={S.mealCta}>
              <p style={S.mealCtaText}>Want a full personalised weekly meal plan?</p>
              <button style={S.mealCtaBtn}>Generate My Meal Plan →</button>
            </div>
          </div>
        ) : (
          <div style={S.proGate}>
            <div style={{ fontSize:"48px", marginBottom:"14px" }}>🍽️</div>
            <h3 style={S.proGateTitle}>AI Meal Planning is a Pro Feature</h3>
            <p style={S.proGateDesc}>Get personalised weekly meal plans, shopping lists, and recipe suggestions based on your scans.</p>
            <button style={S.proGateBtn} onClick={onUpgrade}>Unlock for $9.99/month</button>
            <p style={S.proGateNote}>Cancel anytime · 7-day free trial</p>
          </div>
        )
      )}

      <button style={S.newScanBtn} onClick={onReset}>📸 New Scan</button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAYWALL SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function PaywallScreen({ onUpgrade, onBack }) {
  return (
    <div style={S.page}><Blobs />
      <div style={S.wrap}>
        <div style={S.paywallCard}>
          <div style={{ fontSize:"52px", marginBottom:"14px" }}>🌿</div>
          <h2 style={S.paywallTitle}>You've used your 3 free scans!</h2>
          <p style={S.paywallDesc}>
            You're clearly serious about your health. Unlock unlimited everything
            for less than a smoothie a month.
          </p>
          <div style={S.paywallFeatures}>
            {["✅ Unlimited scans","✅ Unlimited history","✅ AI meal planning",
              "✅ Dietitian network","✅ Weekly health reports","✅ Family profiles"].map((f,i) => (
              <div key={i} style={S.paywallFeature}>{f}</div>
            ))}
          </div>
          <button style={S.paywallBtn} onClick={onUpgrade}>
            Start 7-Day Free Trial → $9.99/mo after
          </button>
          <p style={S.paywallNote}>No commitment · Cancel anytime</p>
          <button style={S.backLink} onClick={onBack}>← Go back</button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  PRICING SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function PricingScreen({ isPro, onUpgrade, onBack }) {
  return (
    <div style={S.page}><Blobs />
      <div style={S.wrap}>
        <button style={S.backLink} onClick={onBack}>← Back</button>
        <h2 style={S.pricingTitle}>Simple, Honest Pricing</h2>
        <p style={S.pricingSub}>Know what you're eating. Feel better. Every day.</p>
        <div style={S.planGrid}>

          {/* FREE */}
          <div style={S.planCard}>
            <p style={S.planName}>Free</p>
            <p style={S.planPrice}>$0</p>
            <p style={S.planPer}>forever</p>
            <div style={S.planDivider} />
            {["3 food scans","Photo scanning","Product search","Barcode scanning",
              "Last 10 scan history","Safety ratings","Holistic alternatives"].map((f,i) => (
              <p key={i} style={S.planFeature}>✅ {f}</p>
            ))}
            {["Unlimited scans","Full history","AI meal planning","Dietitian network"].map((f,i) => (
              <p key={i} style={S.planFeatureLocked}>🔒 {f}</p>
            ))}
            <button style={S.planBtnOutline} onClick={onBack}>Get Started Free</button>
          </div>

          {/* PRO */}
          <div style={{ ...S.planCard, ...S.planCardPro }}>
            <div style={S.popularBadge}>⭐ Most Popular</div>
            <p style={{ ...S.planName,  color:"#fff" }}>Pro</p>
            <p style={{ ...S.planPrice, color:"#fff" }}>$9.99</p>
            <p style={{ ...S.planPer,   color:"rgba(255,255,255,0.65)" }}>per month</p>
            <div style={{ ...S.planDivider, background:"rgba(255,255,255,0.2)" }} />
            {["Unlimited scans","Photo scanning","Product search","Barcode scanning",
              "Unlimited history","Safety ratings","Holistic alternatives",
              "AI meal planning","Dietitian network","Weekly reports","Family profiles"].map((f,i) => (
              <p key={i} style={{ ...S.planFeature, color:"#fff" }}>✅ {f}</p>
            ))}
            <button style={S.planBtnPro} onClick={onUpgrade} disabled={isPro}>
              {isPro ? "✅ Current Plan" : "Start Free 7-Day Trial"}
            </button>
            <p style={{ fontSize:"11px", color:"rgba(255,255,255,0.55)", marginTop:"8px", textAlign:"center" }}>
              Cancel anytime
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  SHARED COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────
function LoadingCard() {
  return (
    <div style={S.loadCard}>
      <div style={S.dots}>
        {[0,1,2].map(i => <span key={i} style={{ ...S.dot, animationDelay:`${i*0.2}s` }} />)}
      </div>
      <p style={S.loadText}>Scanning ingredients & checking safety…</p>
    </div>
  );
}

function Blobs() {
  return (
    <>
      <div style={S.blob1} />
      <div style={S.blob2} />
      <div style={S.blob3} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  STYLES
// ─────────────────────────────────────────────────────────────────────────────
const S = {
  // layout
  page:  { minHeight:"100vh", background:"linear-gradient(160deg,#fdf8f0 0%,#f0fdf4 45%,#fef9f0 100%)", fontFamily:"'DM Sans',sans-serif", position:"relative", overflow:"hidden", paddingBottom:"60px" },
  wrap:  { maxWidth:"580px", margin:"0 auto", padding:"0 18px", position:"relative", zIndex:1 },

  // blobs
  blob1: { position:"fixed", top:"-100px", right:"-100px", width:"420px", height:"420px", borderRadius:"50%", background:"radial-gradient(circle,rgba(134,239,172,0.28) 0%,transparent 70%)", pointerEvents:"none" },
  blob2: { position:"fixed", bottom:"-120px", left:"-120px", width:"460px", height:"460px", borderRadius:"50%", background:"radial-gradient(circle,rgba(251,191,36,0.15) 0%,transparent 70%)", pointerEvents:"none" },
  blob3: { position:"fixed", top:"38%", right:"4%", width:"260px", height:"260px", borderRadius:"50%", background:"radial-gradient(circle,rgba(167,243,208,0.2) 0%,transparent 70%)", pointerEvents:"none" },

  // nav
  nav:          { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"18px 0 14px" },
  navLogo:      { fontFamily:"'Fraunces',serif", fontSize:"19px", fontWeight:700, color:"#1a3d2b", cursor:"pointer" },
  navRight:     { display:"flex", alignItems:"center", gap:"8px" },
  navHistBtn:   { background:"rgba(255,255,255,0.85)", border:"1.5px solid #dcfce7", borderRadius:"12px", padding:"6px 11px", fontSize:"12px", fontWeight:700, color:"#15803d", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  freeBadge:    { background:"#dcfce7", color:"#15803d", borderRadius:"20px", padding:"4px 10px", fontSize:"11px", fontWeight:700 },
  proBadge:     { background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", borderRadius:"20px", padding:"4px 12px", fontSize:"11px", fontWeight:700 },
  navUpgradeBtn:{ background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"20px", padding:"7px 14px", fontSize:"12px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },

  // mode tabs
  modeTabs:  { display:"flex", gap:"8px", marginBottom:"14px" },
  modeTab:   { flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:"4px", padding:"12px 6px", border:"2px solid #dcfce7", borderRadius:"16px", background:"rgba(255,255,255,0.75)", cursor:"pointer", fontFamily:"'DM Sans',sans-serif", transition:"all 0.2s" },
  modeTabOn: { background:"linear-gradient(135deg,#1a3d2b,#22c55e)", borderColor:"#16a34a", boxShadow:"0 4px 14px rgba(34,197,94,0.28)" },
  modeIcon:  { fontSize:"22px" },
  modeLabel: { fontSize:"11px", fontWeight:700 },

  // drop zone
  dropZone:      { background:"rgba(255,255,255,0.78)", backdropFilter:"blur(10px)", border:"2.5px dashed #86efac", borderRadius:"24px", cursor:"pointer", overflow:"hidden", marginBottom:"14px", boxShadow:"0 4px 22px rgba(134,239,172,0.12)" },
  dropZoneHover: { borderColor:"#22c55e", background:"rgba(220,252,231,0.9)", transform:"scale(1.01)" },
  dropInner:     { padding:"52px 24px", textAlign:"center" },
  dropEmoji:     { fontSize:"50px", marginBottom:"12px" },
  dropTitle:     { fontFamily:"'Fraunces',serif", fontSize:"19px", fontWeight:600, color:"#1a3d2b", marginBottom:"6px" },
  dropSub:       { color:"#6b9e7a", fontSize:"13px", marginBottom:"12px" },
  dropPill:      { display:"inline-block", background:"#dcfce7", color:"#15803d", borderRadius:"20px", padding:"4px 14px", fontSize:"11px", fontWeight:600 },
  previewImg:    { width:"100%", height:"256px", objectFit:"cover", display:"block" },
  imgOverlay:    { position:"absolute", bottom:0, left:0, right:0, background:"linear-gradient(transparent,rgba(0,0,0,0.5))", padding:"16px", display:"flex", justifyContent:"center" },
  changePhotoBtn:{ color:"#fff", fontWeight:600, fontSize:"13px", cursor:"pointer", background:"rgba(255,255,255,0.2)", borderRadius:"20px", padding:"6px 18px" },

  // input card (search + barcode)
  inputCard:     { background:"rgba(255,255,255,0.82)", backdropFilter:"blur(12px)", borderRadius:"24px", padding:"28px 20px", marginBottom:"14px", border:"1.5px solid #dcfce7", boxShadow:"0 4px 20px rgba(0,0,0,0.06)" },
  inputCardIcon: { fontSize:"40px", marginBottom:"10px", display:"block", textAlign:"center" },
  inputCardTitle:{ fontFamily:"'Fraunces',serif", fontSize:"20px", fontWeight:700, color:"#1a3d2b", textAlign:"center", marginBottom:"4px" },
  inputCardSub:  { color:"#6b9e7a", fontSize:"13px", textAlign:"center", marginBottom:"18px" },

  // search
  searchWrap:  { position:"relative", marginBottom:"14px" },
  searchInput: { width:"100%", padding:"14px 40px 14px 16px", borderRadius:"14px", border:"2px solid #dcfce7", fontSize:"14px", fontFamily:"'DM Sans',sans-serif", color:"#1a3d2b", background:"#fafff8", outline:"none" },
  clearBtn:    { position:"absolute", right:"12px", top:"50%", transform:"translateY(-50%)", background:"none", border:"none", color:"#9ca3af", fontSize:"14px", cursor:"pointer" },
  chips:       { display:"flex", flexWrap:"wrap", gap:"7px", marginBottom:"16px", alignItems:"center" },
  chipLabel:   { fontSize:"11px", color:"#9ca3af", fontWeight:600 },
  chip:        { background:"#f0fdf4", border:"1.5px solid #bbf7d0", borderRadius:"20px", padding:"5px 12px", fontSize:"12px", fontWeight:600, color:"#15803d", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },

  // barcode
  camOpenBtn:     { width:"100%", background:"linear-gradient(135deg,#1a3d2b,#22c55e)", color:"#fff", border:"none", borderRadius:"14px", padding:"14px", fontSize:"14px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", marginBottom:"14px" },
  camWrap:        { position:"relative", borderRadius:"16px", overflow:"hidden", marginBottom:"14px", background:"#000" },
  camVideo:       { width:"100%", height:"200px", objectFit:"cover", display:"block" },
  camOverlay:     { position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center" },
  scanLine:       { position:"absolute", width:"70%", height:"2px", background:"rgba(34,197,94,0.9)", boxShadow:"0 0 8px rgba(34,197,94,0.8)", animation:"scanMove 2s ease-in-out infinite" },
  camHint:        { textAlign:"center", color:"rgba(255,255,255,0.8)", fontSize:"11px", fontWeight:600, background:"rgba(0,0,0,0.5)", padding:"4px 0", margin:0 },
  camCancelBtn:   { width:"100%", background:"rgba(0,0,0,0.6)", color:"#fff", border:"none", padding:"10px", fontSize:"13px", fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  orRow:          { textAlign:"center", borderTop:"1px solid #e5e7eb", margin:"14px 0", position:"relative" },
  orLabel:        { position:"relative", top:"-10px", background:"rgba(255,255,255,0.92)", padding:"0 12px", color:"#9ca3af", fontSize:"12px", fontWeight:600 },
  barcodeInputWrap:{ display:"flex", alignItems:"center", gap:"10px", background:"#fafff8", border:"2px solid #dcfce7", borderRadius:"14px", padding:"4px 4px 4px 14px", marginBottom:"12px" },
  barcodeLines:   { color:"#22c55e", fontSize:"18px", fontWeight:700, letterSpacing:"-2px", flexShrink:0 },
  barcodeInput:   { flex:1, border:"none", background:"transparent", fontSize:"15px", fontFamily:"'DM Sans',sans-serif", color:"#1a3d2b", outline:"none", padding:"10px 4px", fontWeight:600, letterSpacing:"1px" },

  // buttons
  bigBtn:    { width:"100%", background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"18px", padding:"17px", fontSize:"16px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 6px 22px rgba(34,197,94,0.36)", marginBottom:"20px" },
  errorBox:  { background:"#ffe4e6", border:"1px solid #fda4af", borderRadius:"14px", padding:"14px 18px", color:"#881337", fontSize:"14px", marginBottom:"12px" },

  // loading
  loadCard: { background:"rgba(255,255,255,0.85)", borderRadius:"20px", padding:"32px", textAlign:"center", marginBottom:"20px" },
  dots:     { display:"flex", justifyContent:"center", gap:"8px", marginBottom:"14px" },
  dot:      { width:"10px", height:"10px", borderRadius:"50%", background:"#22c55e", display:"inline-block", animation:"bounce 1.2s ease-in-out infinite" },
  loadText: { color:"#4a7c5c", fontSize:"14px", fontWeight:500 },

  // history
  histHead:      { display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:"14px", paddingTop:"6px" },
  histTitle:     { fontFamily:"'Fraunces',serif", fontSize:"22px", fontWeight:700, color:"#1a3d2b" },
  histSub:       { color:"#6b9e7a", fontSize:"13px", marginTop:"2px" },
  histClearBtn:  { background:"#ffe4e6", border:"none", borderRadius:"10px", padding:"7px 12px", fontSize:"12px", fontWeight:700, color:"#be123c", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  histProBanner: { background:"linear-gradient(135deg,#1a3d2b,#15803d)", borderRadius:"14px", padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"14px" },
  histProBtn:    { background:"#fff", color:"#15803d", border:"none", borderRadius:"10px", padding:"6px 14px", fontSize:"12px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  histEmpty:     { textAlign:"center", padding:"48px 24px", background:"rgba(255,255,255,0.75)", borderRadius:"20px", border:"1.5px dashed #dcfce7" },
  histList:      { display:"flex", flexDirection:"column", gap:"8px", marginBottom:"20px" },
  histCard:      { background:"rgba(255,255,255,0.88)", borderRadius:"16px", padding:"14px 16px", display:"flex", alignItems:"center", gap:"12px", boxShadow:"0 2px 10px rgba(0,0,0,0.05)", border:"1.5px solid #dcfce7", cursor:"pointer" },
  histSrcIcon:   { fontSize:"22px", flexShrink:0 },
  histFoodName:  { fontWeight:700, fontSize:"14px", color:"#1a3d2b" },
  histBrand:     { fontSize:"12px", color:"#6b9e7a" },
  histDate:      { fontSize:"11px", color:"#9ca3af", marginTop:"2px" },
  histScore:     { fontFamily:"'Fraunces',serif", fontSize:"22px", fontWeight:700 },
  histArrow:     { color:"#9ca3af", fontSize:"18px" },

  // results — overall
  overallCard:    { borderRadius:"22px", border:"2px solid", padding:"20px", marginBottom:"16px", boxShadow:"0 4px 24px rgba(0,0,0,0.07)" },
  overallRow:     { display:"flex", gap:"14px", alignItems:"flex-start", marginBottom:"12px" },
  overallThumb:   { width:"70px", height:"70px", borderRadius:"13px", objectFit:"cover", flexShrink:0, boxShadow:"0 4px 12px rgba(0,0,0,0.14)" },
  overallBadge:   { display:"inline-block", background:"rgba(255,255,255,0.6)", borderRadius:"20px", padding:"2px 10px", fontSize:"11px", fontWeight:700, color:"#1a3d2b", marginBottom:"4px" },
  overallName:    { fontFamily:"'Fraunces',serif", fontSize:"21px", fontWeight:700, color:"#1a3d2b", lineHeight:1.1, marginBottom:"2px" },
  overallBrand:   { color:"#22c55e", fontSize:"12px", fontWeight:700, marginBottom:"2px" },
  overallDesc:    { color:"#4a7c5c", fontSize:"12px", lineHeight:1.5 },
  scoreBox:       { display:"flex", flexDirection:"column", alignItems:"center", background:"rgba(255,255,255,0.65)", borderRadius:"14px", padding:"10px 12px", flexShrink:0 },
  scoreNum:       { fontFamily:"'Fraunces',serif", fontSize:"26px", fontWeight:700, lineHeight:1 },
  scoreOf:        { fontSize:"10px", color:"#6b7280", fontWeight:600 },
  overallSummary: { color:"#2d5a3d", fontSize:"13px", lineHeight:1.65, background:"rgba(255,255,255,0.5)", borderRadius:"12px", padding:"10px 12px" },

  // tabs
  tabRow:   { display:"flex", gap:"6px", marginBottom:"14px", overflowX:"auto", paddingBottom:"4px" },
  tabBtn:   { flexShrink:0, padding:"9px 12px", border:"2px solid #d1fae5", borderRadius:"12px", background:"rgba(255,255,255,0.7)", color:"#4a7c5c", fontWeight:600, fontSize:"12px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  tabBtnOn: { background:"linear-gradient(135deg,#22c55e,#16a34a)", borderColor:"#16a34a", color:"#fff", boxShadow:"0 4px 14px rgba(34,197,94,0.3)" },

  // ingredients
  list:         { display:"flex", flexDirection:"column", gap:"10px", marginBottom:"16px" },
  ingCard:      { borderRadius:"15px", padding:"13px 15px", boxShadow:"0 2px 8px rgba(0,0,0,0.05)", cursor:"pointer" },
  ingRow:       { display:"flex", alignItems:"center", gap:"10px" },
  ingEmoji:     { fontSize:"22px", flexShrink:0 },
  ingNameRow:   { display:"flex", alignItems:"center", gap:"7px", flexWrap:"wrap", marginBottom:"4px" },
  ingName:      { fontWeight:700, fontSize:"14px", color:"#1a3d2b" },
  allergenBadge:{ background:"#fef3c7", color:"#b45309", borderRadius:"20px", padding:"2px 7px", fontSize:"10px", fontWeight:700 },
  harmBadge:    { borderRadius:"20px", padding:"2px 9px", fontSize:"10px", fontWeight:700, display:"inline-block" },
  chevron:      { color:"#9ca3af", fontSize:"11px", flexShrink:0 },
  ingDetail:    { marginTop:"10px", paddingTop:"10px", borderTop:"1px solid rgba(0,0,0,0.07)" },
  ingMetaRow:   { display:"flex", gap:"7px", flexWrap:"wrap" },
  metaChip:     { background:"rgba(255,255,255,0.7)", border:"1px solid rgba(0,0,0,0.08)", borderRadius:"20px", padding:"3px 9px", fontSize:"11px", color:"#374151" },
  foundLabel:   { fontSize:"10px", fontWeight:700, color:"#6b7280", textTransform:"uppercase", letterSpacing:"0.5px", marginBottom:"5px" },
  tagRow:       { display:"flex", flexWrap:"wrap", gap:"5px" },
  tag:          { background:"rgba(255,255,255,0.75)", border:"1px solid rgba(0,0,0,0.08)", borderRadius:"20px", padding:"2px 9px", fontSize:"11px", color:"#374151" },

  // insights
  insightCard: { background:"rgba(255,255,255,0.82)", borderRadius:"15px", padding:"14px", boxShadow:"0 2px 8px rgba(0,0,0,0.05)", border:"1.5px solid #dcfce7", marginBottom:"8px" },
  insightHead: { display:"flex", alignItems:"center", gap:"8px", marginBottom:"6px" },
  insightIcon: { fontSize:"20px" },
  insightLabel:{ fontWeight:700, fontSize:"13px", color:"#1a3d2b" },
  insightText: { fontSize:"13px", color:"#4a7c5c", lineHeight:1.65 },
  dietCard:    { background:"linear-gradient(135deg,#f0fdf4,#dcfce7)", borderRadius:"15px", padding:"16px", border:"1.5px solid #86efac", marginTop:"2px" },
  dietHead:    { fontWeight:700, fontSize:"14px", color:"#1a3d2b", marginBottom:"6px" },
  dietText:    { fontSize:"13px", color:"#2d5a3d", lineHeight:1.65, marginBottom:"12px", fontStyle:"italic" },
  referralBtn: { width:"100%", background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"12px", padding:"12px", fontSize:"13px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },

  // alternatives
  altGrid:   { display:"grid", gridTemplateColumns:"1fr 1fr", gap:"10px", marginBottom:"12px" },
  altCard:   { background:"rgba(255,255,255,0.82)", borderRadius:"17px", padding:"16px 12px", boxShadow:"0 3px 14px rgba(0,0,0,0.06)", border:"1.5px solid #dcfce7", textAlign:"center" },
  altEmoji:  { fontSize:"28px", marginBottom:"7px" },
  altName:   { fontFamily:"'Fraunces',serif", fontSize:"14px", fontWeight:700, color:"#1a3d2b", marginBottom:"5px" },
  altReason: { fontSize:"11px", color:"#4a7c5c", lineHeight:1.5, marginBottom:"9px" },
  altBenefit:{ background:"linear-gradient(135deg,#dcfce7,#bbf7d0)", borderRadius:"9px", padding:"5px 9px", fontSize:"10px", fontWeight:700, color:"#15803d" },
  tipCard:   { background:"linear-gradient(135deg,#f0fdf4,#dcfce7)", borderRadius:"17px", padding:"16px", display:"flex", gap:"10px", alignItems:"flex-start", border:"1.5px solid #86efac", marginBottom:"18px" },
  tipText:   { color:"#1a3d2b", fontSize:"13px", lineHeight:1.65 },

  // meal
  mealCard:    { background:"rgba(255,255,255,0.88)", borderRadius:"20px", padding:"22px", border:"1.5px solid #dcfce7", marginBottom:"18px" },
  mealHead:    { fontFamily:"'Fraunces',serif", fontSize:"19px", fontWeight:700, color:"#1a3d2b", marginBottom:"10px" },
  mealText:    { fontSize:"14px", color:"#2d5a3d", lineHeight:1.75, marginBottom:"18px" },
  mealCta:     { background:"linear-gradient(135deg,#dcfce7,#bbf7d0)", borderRadius:"13px", padding:"14px", textAlign:"center" },
  mealCtaText: { fontSize:"13px", color:"#1a3d2b", fontWeight:600, marginBottom:"9px" },
  mealCtaBtn:  { background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"11px", padding:"11px 22px", fontSize:"13px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },
  proGate:     { background:"rgba(255,255,255,0.88)", borderRadius:"20px", padding:"32px 22px", textAlign:"center", border:"1.5px solid #dcfce7", marginBottom:"18px" },
  proGateTitle:{ fontFamily:"'Fraunces',serif", fontSize:"20px", fontWeight:700, color:"#1a3d2b", marginBottom:"9px" },
  proGateDesc: { fontSize:"13px", color:"#4a7c5c", lineHeight:1.65, marginBottom:"18px" },
  proGateBtn:  { width:"100%", background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"15px", padding:"15px", fontSize:"15px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 6px 20px rgba(34,197,94,0.34)", marginBottom:"7px" },
  proGateNote: { fontSize:"12px", color:"#6b9e7a" },
  newScanBtn:  { width:"100%", background:"rgba(255,255,255,0.88)", border:"2px solid #86efac", borderRadius:"17px", padding:"15px", fontSize:"14px", fontWeight:700, color:"#15803d", cursor:"pointer", fontFamily:"'DM Sans',sans-serif", marginBottom:"22px" },

  // paywall
  paywallCard:    { background:"rgba(255,255,255,0.9)", borderRadius:"28px", padding:"34px 26px", textAlign:"center", marginTop:"36px", boxShadow:"0 8px 40px rgba(0,0,0,0.09)", border:"1.5px solid #dcfce7" },
  paywallTitle:   { fontFamily:"'Fraunces',serif", fontSize:"24px", fontWeight:700, color:"#1a3d2b", marginBottom:"10px" },
  paywallDesc:    { fontSize:"14px", color:"#4a7c5c", lineHeight:1.65, marginBottom:"22px" },
  paywallFeatures:{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"8px", marginBottom:"22px", textAlign:"left" },
  paywallFeature: { background:"#f0fdf4", borderRadius:"10px", padding:"9px 12px", fontSize:"12px", color:"#15803d", fontWeight:600 },
  paywallBtn:     { width:"100%", background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"17px", padding:"17px", fontSize:"15px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 6px 22px rgba(34,197,94,0.36)", marginBottom:"9px" },
  paywallNote:    { fontSize:"12px", color:"#6b9e7a", marginBottom:"14px" },
  backLink:       { background:"none", border:"none", color:"#22c55e", fontWeight:700, fontSize:"14px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" },

  // pricing
  pricingTitle: { fontFamily:"'Fraunces',serif", fontSize:"30px", fontWeight:700, color:"#1a3d2b", textAlign:"center", paddingTop:"16px", marginBottom:"6px" },
  pricingSub:   { fontSize:"14px", color:"#4a7c5c", textAlign:"center", marginBottom:"24px" },
  planGrid:     { display:"grid", gridTemplateColumns:"1fr 1fr", gap:"14px", marginBottom:"28px" },
  planCard:     { background:"rgba(255,255,255,0.88)", borderRadius:"20px", padding:"22px 16px", border:"1.5px solid #dcfce7", boxShadow:"0 4px 20px rgba(0,0,0,0.07)", position:"relative" },
  planCardPro:  { background:"linear-gradient(160deg,#22c55e,#16a34a)", border:"none", boxShadow:"0 8px 32px rgba(34,197,94,0.4)" },
  popularBadge: { position:"absolute", top:"-12px", left:"50%", transform:"translateX(-50%)", background:"#fbbf24", color:"#78350f", borderRadius:"20px", padding:"3px 12px", fontSize:"10px", fontWeight:700, whiteSpace:"nowrap" },
  planName:     { fontFamily:"'Fraunces',serif", fontSize:"19px", fontWeight:700, color:"#1a3d2b", marginBottom:"5px" },
  planPrice:    { fontFamily:"'Fraunces',serif", fontSize:"34px", fontWeight:700, color:"#1a3d2b", lineHeight:1 },
  planPer:      { fontSize:"11px", color:"#6b9e7a", marginBottom:"12px" },
  planDivider:  { height:"1px", background:"#dcfce7", marginBottom:"12px" },
  planFeature:      { fontSize:"11px", color:"#2d5a3d", fontWeight:600, padding:"3px 0" },
  planFeatureLocked:{ fontSize:"11px", color:"#9ca3af", padding:"3px 0" },
  planBtnOutline:   { width:"100%", background:"none", border:"2px solid #22c55e", color:"#22c55e", borderRadius:"13px", padding:"11px", fontSize:"13px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", marginTop:"14px" },
  planBtnPro:       { width:"100%", background:"rgba(255,255,255,0.95)", border:"none", color:"#16a34a", borderRadius:"13px", padding:"11px", fontSize:"13px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", marginTop:"14px", boxShadow:"0 4px 12px rgba(0,0,0,0.13)" },

  // home
  hero:         { textAlign:"center", paddingTop:"36px", paddingBottom:"28px" },
  heroEmoji:    { fontSize:"58px", display:"block", marginBottom:"10px" },
  heroTitle:    { fontFamily:"'Fraunces',serif", fontSize:"44px", fontWeight:700, color:"#1a3d2b", letterSpacing:"-1.5px", marginBottom:"12px" },
  heroTag:      { fontSize:"16px", color:"#4a7c5c", lineHeight:1.65, marginBottom:"26px" },
  heroBtn:      { background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff", border:"none", borderRadius:"22px", padding:"17px 34px", fontSize:"16px", fontWeight:700, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", boxShadow:"0 8px 28px rgba(34,197,94,0.38)", marginBottom:"9px" },
  heroNote:     { color:"#6b9e7a", fontSize:"12px" },
  featureGrid:  { display:"grid", gridTemplateColumns:"1fr 1fr", gap:"10px", marginBottom:"22px" },
  featureCard:  { background:"rgba(255,255,255,0.78)", borderRadius:"17px", padding:"16px 14px", border:"1.5px solid #dcfce7" },
  featureEmoji: { fontSize:"24px", display:"block", marginBottom:"7px" },
  featureTitle: { fontFamily:"'Fraunces',serif", fontSize:"14px", fontWeight:700, color:"#1a3d2b", marginBottom:"5px" },
  featureDesc:  { fontSize:"11px", color:"#4a7c5c", lineHeight:1.55 },
  socialCard:   { background:"rgba(255,255,255,0.65)", borderRadius:"15px", padding:"14px 18px", marginBottom:"18px", border:"1.5px solid #dcfce7" },
  socialLine:   { fontSize:"12px", color:"#2d5a3d", lineHeight:1.85, fontStyle:"italic" },
  pricingLink:  { display:"block", textAlign:"center", background:"none", border:"none", color:"#22c55e", fontWeight:700, fontSize:"14px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif", paddingBottom:"22px" },

  footer: { textAlign:"center", color:"#6b9e7a", fontSize:"11px", fontWeight:500, paddingTop:"8px" },
};

// ─────────────────────────────────────────────────────────────────────────────
//  INJECT GLOBAL STYLES
// ─────────────────────────────────────────────────────────────────────────────
const _style = document.createElement("style");
_style.textContent = `
  @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;0,600;0,700;1,400&family=DM+Sans:wght@400;500;600;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { -webkit-font-smoothing: antialiased; }
  @keyframes bounce   { 0%,80%,100%{transform:translateY(0)} 40%{transform:translateY(-8px)} }
  @keyframes scanMove { 0%,100%{top:20%} 50%{top:76%} }
  button:active { transform: scale(0.97); }
  ::-webkit-scrollbar       { width: 4px; height: 4px; }
  ::-webkit-scrollbar-thumb { background: #86efac; border-radius: 4px; }
`;
document.head.appendChild(_style);
