from fastapi import FastAPI
from pydantic import BaseModel, Field
from typing import Optional, Literal, List, Dict, Any
from datetime import date, timedelta

app = FastAPI(title="SwasthyaSetu AI Service", version="0.1.0")


class RiskScoreRequest(BaseModel):
    # Minimal, implementable MVP contract. (Later: expand with vitals, lab results, etc.)
    age: int = Field(ge=0, le=120)
    has_fever: bool = False
    has_cough: bool = False
    has_diarrhea: bool = False
    pregnant: bool = False
    elderly_followup_needed: bool = False


@app.get("/health")
def health():
    return {"ok": True}

Confidence = Literal["LOW", "MEDIUM", "HIGH"]


class OutbreakSignal(BaseModel):
    key: str
    value: float
    baseline: float
    delta: float
    reason: str


class OutbreakRequest(BaseModel):
    scope: Literal["CITY", "ZONE", "WARD", "SLUM_CLUSTER"] = "CITY"
    scope_id: Optional[str] = None
    window_days: int = Field(default=7, ge=3, le=28)
    baseline_days: int = Field(default=28, ge=14, le=90)
    # Aggregated counts from NestJS (already filtered by scope).
    symptom_counts_window: Dict[str, int] = Field(default_factory=dict)
    symptom_counts_baseline: Dict[str, int] = Field(default_factory=dict)
    disease_counts_window: Dict[str, int] = Field(default_factory=dict)
    disease_counts_baseline: Dict[str, int] = Field(default_factory=dict)
    population_estimate: Optional[int] = Field(default=None, ge=0)


class OutbreakResponse(BaseModel):
    risk_score_0_100: int
    band: Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
    confidence: Confidence
    reasons: List[str]
    signals: List[OutbreakSignal]
    admin_suggestions: List[str]


def _ratio_delta(window: float, baseline: float) -> float:
    # baseline could be 0 in sparse wards
    if baseline <= 0:
        return 2.0 if window > 0 else 0.0
    return (window / baseline) - 1.0


@app.post("/outbreak/early-warning", response_model=OutbreakResponse)
def outbreak_early_warning(req: OutbreakRequest):
    # Simple explainable scoring:
    # - Compare window symptom/disease counts with baseline normalized to same window length.
    window = float(req.window_days)
    baseline_window_equiv = float(req.baseline_days) and (float(req.window_days) / float(req.baseline_days))

    signals: List[OutbreakSignal] = []
    score = 0.0

    def add_signal(key: str, w: float, b_total: float, weight: float, label: str):
        b = b_total * baseline_window_equiv
        delta = _ratio_delta(w, b)
        # clamp delta contribution
        contrib = max(0.0, min(3.0, delta)) * weight
        nonlocal score
        score += contrib
        if delta > 0.35 and w >= 3:
            signals.append(
                OutbreakSignal(
                    key=key,
                    value=w,
                    baseline=round(b, 2),
                    delta=round(delta, 2),
                    reason=f"{label} up by {int(round(delta*100))}% vs baseline",
                )
            )

    # Symptoms: fever/diarrhea/respiratory; plus vector-borne indicator via disease names containing dengue-like.
    w_sym = {k: float(v) for k, v in req.symptom_counts_window.items()}
    b_sym = {k: float(v) for k, v in req.symptom_counts_baseline.items()}
    add_signal("fever", w_sym.get("fever", 0.0), b_sym.get("fever", 0.0), 18.0, "Fever reports")
    add_signal("diarrhea", w_sym.get("diarrhea", 0.0), b_sym.get("diarrhea", 0.0), 16.0, "Diarrhea reports")
    add_signal("respiratory", w_sym.get("respiratory", 0.0), b_sym.get("respiratory", 0.0), 14.0, "Respiratory complaints")
    add_signal("vector_borne", w_sym.get("vector_borne", 0.0), b_sym.get("vector_borne", 0.0), 20.0, "Vector-borne indicators")

    # Disease counts: communicable spike adds weight
    w_dis = {k: float(v) for k, v in req.disease_counts_window.items()}
    b_dis = {k: float(v) for k, v in req.disease_counts_baseline.items()}
    add_signal("communicable_cases", w_dis.get("COMMUNICABLE", 0.0), b_dis.get("COMMUNICABLE", 0.0), 22.0, "Communicable cases")

    # Convert to 0-100, capped. Keep uncertainty honest.
    risk = int(max(0, min(100, round(score))))
    if risk >= 85:
        band = "CRITICAL"
    elif risk >= 65:
        band = "HIGH"
    elif risk >= 40:
        band = "MODERATE"
    else:
        band = "LOW"

    # Confidence: low when sparse data
    total_window = sum(req.symptom_counts_window.values()) + sum(req.disease_counts_window.values())
    if total_window < 8:
        confidence = "LOW"
    elif total_window < 25:
        confidence = "MEDIUM"
    else:
        confidence = "HIGH"

    reasons = [s.reason for s in signals[:6]]
    if not reasons:
        reasons = ["No unusual increases detected in the selected window."]

    suggestions: List[str] = []
    if band in ("HIGH", "CRITICAL"):
        suggestions.append("Activate ward-level rapid response and verify cases with facility line-list.")
        suggestions.append("Deploy targeted fever survey and vector source reduction in affected pockets.")
    if any(s.key == "diarrhea" for s in signals):
        suggestions.append("Replenish ORS and ensure safe water messaging; check hotspot sanitation.")
    if any(s.key == "respiratory" for s in signals):
        suggestions.append("Set up respiratory screening desk at nearest UPHC/PHC; promote mask and hygiene messaging.")
    if any(s.key == "vector_borne" for s in signals):
        suggestions.append("Coordinate fogging/larvicide in high-risk lanes; prioritize high-density slum clusters.")

    return OutbreakResponse(
        risk_score_0_100=risk,
        band=band,
        confidence=confidence,
        reasons=reasons,
        signals=signals,
        admin_suggestions=suggestions[:6],
    )


class BeneficiaryProfile(BaseModel):
    citizen_id: str
    ward_id: Optional[str] = None
    age: int = Field(ge=0, le=120)
    is_pregnant: bool = False
    pregnancy_high_risk: bool = False
    child_undernutrition_risk: bool = False
    under_immunized: bool = False
    adolescent_anemia_risk: bool = False
    elderly_ncd_risk: bool = False
    elderly_followup_needed: bool = False
    household_is_high_density_slum: bool = False


class BeneficiaryPrioritizationRequest(BaseModel):
    profiles: List[BeneficiaryProfile]


class BeneficiaryPrioritized(BaseModel):
    citizen_id: str
    priority_score_0_100: int
    band: Literal["LOW", "MEDIUM", "HIGH"]
    confidence: Confidence
    reason_tags: List[str]
    suggested_schemes: List[Dict[str, Any]]
    suggested_interventions: List[str]


class BeneficiaryPrioritizationResponse(BaseModel):
    items: List[BeneficiaryPrioritized]


def _scheme_match(profile: BeneficiaryProfile) -> List[Dict[str, Any]]:
    # Rules are explainable; scheme codes align with seeded demo (JSY, PMJAY, POSHAN).
    matches: List[Dict[str, Any]] = []
    if profile.is_pregnant:
        matches.append({"code": "JSY", "why": ["Pregnant beneficiary", "Encourage ANC visits and safe delivery incentives"]})
    if profile.child_undernutrition_risk:
        matches.append({"code": "POSHAN", "why": ["Child undernutrition risk flagged", "Nutrition monitoring and counseling support"]})
    if profile.elderly_ncd_risk or profile.elderly_followup_needed:
        matches.append({"code": "PMJAY", "why": ["Chronic risk/follow-up needed", "Potential for secondary/tertiary care coverage"]})
    if profile.household_is_high_density_slum:
        matches.append({"code": "PMJAY", "why": ["Vulnerable household context", "Prioritize coverage verification and referral readiness"]})
    return matches


@app.post("/beneficiaries/prioritize", response_model=BeneficiaryPrioritizationResponse)
def prioritize_beneficiaries(req: BeneficiaryPrioritizationRequest):
    out: List[BeneficiaryPrioritized] = []
    for p in req.profiles:
        score = 0
        tags: List[str] = []

        if p.is_pregnant:
            score += 20
            tags.append("PREGNANT")
        if p.pregnancy_high_risk:
            score += 25
            tags.append("PREGNANCY_HIGH_RISK")
        if p.child_undernutrition_risk:
            score += 22
            tags.append("CHILD_UNDERNUTRITION_RISK")
        if p.under_immunized:
            score += 18
            tags.append("UNDER_IMMUNIZED")
        if p.adolescent_anemia_risk:
            score += 15
            tags.append("ADOLESCENT_ANEMIA_RISK")
        if p.elderly_ncd_risk:
            score += 18
            tags.append("ELDERLY_NCD_RISK")
        if p.elderly_followup_needed:
            score += 14
            tags.append("ELDERLY_FOLLOWUP_NEEDED")
        if p.household_is_high_density_slum:
            score += 6
            tags.append("HIGH_DENSITY_CONTEXT")

        # Age weighting without fake precision
        if p.age >= 60:
            score += 6

        score = min(100, score)
        band: Literal["LOW", "MEDIUM", "HIGH"] = "LOW" if score < 30 else "MEDIUM" if score < 60 else "HIGH"

        # Confidence: lower if only one weak signal
        strong_signals = sum(
            [
                1 if p.pregnancy_high_risk else 0,
                1 if p.child_undernutrition_risk else 0,
                1 if p.under_immunized else 0,
                1 if p.elderly_ncd_risk else 0,
            ]
        )
        if strong_signals == 0 and score < 30:
            conf = "LOW"
        elif strong_signals <= 1:
            conf = "MEDIUM"
        else:
            conf = "HIGH"

        interventions: List[str] = []
        if "PREGNANCY_HIGH_RISK" in tags:
            interventions.append("Schedule ANC follow-up and referral plan to nearest facility")
        if "UNDER_IMMUNIZED" in tags:
            interventions.append("Target immunization drive and due-dose scheduling")
        if "CHILD_UNDERNUTRITION_RISK" in tags:
            interventions.append("Nutrition counseling + weekly MUAC monitoring")
        if "ELDERLY_FOLLOWUP_NEEDED" in tags or "ELDERLY_NCD_RISK" in tags:
            interventions.append("Elderly NCD follow-up and medication adherence check")

        out.append(
            BeneficiaryPrioritized(
                citizen_id=p.citizen_id,
                priority_score_0_100=score,
                band=band,
                confidence=conf,
                reason_tags=tags or ["NO_FLAGS"],
                suggested_schemes=_scheme_match(p),
                suggested_interventions=interventions[:4],
            )
        )

    out.sort(key=lambda x: x.priority_score_0_100, reverse=True)
    return BeneficiaryPrioritizationResponse(items=out[:200])


class ForecastPoint(BaseModel):
    day: str
    projected: int
    low: int
    high: int
    confidence: Confidence


class ForecastRequest(BaseModel):
    horizon_days: int = Field(default=7, ge=7, le=14)
    # Input time series of daily counts (oldest->newest)
    history: List[int] = Field(min_length=7, max_length=60)


class ForecastResponse(BaseModel):
    horizon_days: int
    method: str
    points: List[ForecastPoint]
    notes: List[str]


@app.post("/forecast", response_model=ForecastResponse)
def forecast(req: ForecastRequest):
    # Lightweight, explainable projection: 7-day moving average + mild trend
    hist = req.history
    window = min(7, len(hist))
    avg = sum(hist[-window:]) / float(window)
    prev = sum(hist[-2 * window : -window]) / float(window) if len(hist) >= 2 * window else avg
    trend = avg - prev

    points: List[ForecastPoint] = []
    today = date.today()

    # uncertainty bands widen with horizon and volatility
    volatility = max(1.0, (max(hist[-window:]) - min(hist[-window:])) / 2.0)
    for i in range(1, req.horizon_days + 1):
        proj = max(0, int(round(avg + trend * min(1.0, i / 7.0))))
        spread = int(round(volatility * (1.0 + i / 10.0)))
        low = max(0, proj - spread)
        high = proj + spread
        conf: Confidence = "HIGH" if len(hist) >= 21 and volatility <= 5 else "MEDIUM" if len(hist) >= 14 else "LOW"
        points.append(
            ForecastPoint(
                day=(today + timedelta(days=i)).isoformat(),
                projected=proj,
                low=low,
                high=high,
                confidence=conf,
            )
        )

    notes = [
        "Projection uses recent moving average with a mild trend adjustment.",
        "Bands reflect recent volatility; treat as planning guidance, not certainty.",
    ]
    return ForecastResponse(horizon_days=req.horizon_days, method="moving_average_trend", points=points, notes=notes)


class ActionCard(BaseModel):
    title: str
    priority: Literal["LOW", "MEDIUM", "HIGH"]
    why: List[str]
    suggested_owner: Literal["ADMIN", "MEDICAL_OFFICER", "ASHA_WORKER", "HOSPITAL_STAFF"]
    suggested_due_days: int = Field(ge=1, le=30)
    download_payload: Dict[str, Any]


class ActionCardsRequest(BaseModel):
    outbreak: Optional[OutbreakResponse] = None
    top_wards: List[Dict[str, Any]] = Field(default_factory=list)
    top_beneficiaries: List[BeneficiaryPrioritized] = Field(default_factory=list)
    low_stock_flags: List[Dict[str, Any]] = Field(default_factory=list)


class ActionCardsResponse(BaseModel):
    cards: List[ActionCard]


@app.post("/action-cards", response_model=ActionCardsResponse)
def action_cards(req: ActionCardsRequest):
    cards: List[ActionCard] = []

    if req.outbreak and req.outbreak.band in ("HIGH", "CRITICAL"):
        cards.append(
            ActionCard(
                title="Deploy screening camp in hotspot area",
                priority="HIGH",
                why=req.outbreak.reasons[:3],
                suggested_owner="MEDICAL_OFFICER",
                suggested_due_days=2,
                download_payload={"type": "SCREENING_CAMP", "band": req.outbreak.band, "reasons": req.outbreak.reasons},
            )
        )

    if any(x.get("type") == "VACCINE_LOW_STOCK" for x in req.low_stock_flags):
        cards.append(
            ActionCard(
                title="Replenish vaccine stock (priority)",
                priority="HIGH",
                why=["Vaccine stock below reorder level at one or more facilities."],
                suggested_owner="HOSPITAL_STAFF",
                suggested_due_days=3,
                download_payload={"type": "REPLENISH_VACCINES", "facilities": req.low_stock_flags},
            )
        )

    # Immunization drive if many under-immunized beneficiaries
    under_imm = sum(1 for b in req.top_beneficiaries if "UNDER_IMMUNIZED" in b.reason_tags)
    if under_imm >= 5:
        cards.append(
            ActionCard(
                title="Target immunization drive in high-risk ward(s)",
                priority="MEDIUM",
                why=[f"{under_imm} high-priority under-immunized children identified in top list."],
                suggested_owner="ADMIN",
                suggested_due_days=7,
                download_payload={"type": "IMMUNIZATION_DRIVE", "count": under_imm},
            )
        )

    # Nutrition interventions
    nutr = sum(1 for b in req.top_beneficiaries if "CHILD_UNDERNUTRITION_RISK" in b.reason_tags)
    if nutr >= 4:
        cards.append(
            ActionCard(
                title="Nutrition intervention follow-ups for identified children",
                priority="MEDIUM",
                why=[f"{nutr} children flagged with undernutrition risk."],
                suggested_owner="ASHA_WORKER",
                suggested_due_days=5,
                download_payload={"type": "NUTRITION_FOLLOWUPS", "count": nutr},
            )
        )

    # ORS replenish if diarrhea signal
    if req.outbreak and any(s.key == "diarrhea" for s in req.outbreak.signals):
        cards.append(
            ActionCard(
                title="Replenish ORS at nearby UPHC/PHC",
                priority="MEDIUM",
                why=["Diarrhea reports increased vs baseline."],
                suggested_owner="HOSPITAL_STAFF",
                suggested_due_days=4,
                download_payload={"type": "REPLENISH_ORS"},
            )
        )

    if not cards:
        cards.append(
            ActionCard(
                title="Maintain routine monitoring",
                priority="LOW",
                why=["No high-severity signals detected for the selected window."],
                suggested_owner="ADMIN",
                suggested_due_days=14,
                download_payload={"type": "ROUTINE_MONITORING"},
            )
        )

    return ActionCardsResponse(cards=cards[:8])


@app.post("/risk-score")
def risk_score(req: RiskScoreRequest):
    score = 0
    score += 2 if req.has_fever else 0
    score += 1 if req.has_cough else 0
    score += 2 if req.has_diarrhea else 0
    score += 2 if req.pregnant else 0
    score += 2 if req.elderly_followup_needed else 0
    score += 1 if req.age >= 60 else 0

    # 0-10 normalization
    score = min(10, score)
    band = "LOW" if score <= 3 else "MEDIUM" if score <= 6 else "HIGH"
    return {"score": score, "band": band}

