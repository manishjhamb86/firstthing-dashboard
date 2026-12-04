/**
 * Reads a signed energy-savings agreement for the terms a bill rests on
 * (2026-12-04, user-asked: "use AI to read the agreement and auto fill the
 * data after confirming with the user"). The model proposes; nothing it
 * returns is saved until a person has seen each figure beside the words it
 * came from and confirmed it (agreement-terms actions).
 *
 * Every figure carries the verbatim text it was read from, and anything the
 * document leaves open comes back as a question rather than a guess — the
 * same shape as the invoice and document readers.
 */
import { GoogleGenAI } from "@google/genai";
import { withModelFallback } from "./gemini-models";

let client: GoogleGenAI | null = null;
function gemini(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

export type AgreementFigure = { value: number | null; sourceText: string };

export type AgreementArea = {
  /** The area or circuit as the agreement names it ("basement parking area"). */
  area: string;
  minimumLights: AgreementFigure;
  /** Pre-installation consumption as the agreement states it, per month. */
  preInstallKwhPerMonth: AgreementFigure;
  /** The agreed (benchmark) saving %. */
  savingsPct: AgreementFigure;
};

export type ExtractedAgreement = {
  societyNameOnDocument: string;
  areas: AgreementArea[];
  /** "share" = FirsThing is paid a % of the saving; "fixed" = a fixed monthly fee. */
  pricingModel: "share" | "fixed" | "unknown";
  firsthingSharePct: AgreementFigure;
  societySharePct: AgreementFigure;
  fixedMonthlyFeeInr: AgreementFigure;
  unitElectricityRateInr: AgreementFigure;
  tolerancePct: AgreementFigure;
  termMonths: AgreementFigure;
  spareLights: AgreementFigure;
  lateFeePctPerMonth: AgreementFigure;
  /** How many bills in a row must be late before the late fee applies, if the agreement says. */
  lateFeeAfterMonths: AgreementFigure;
  signedOn: { value: string; sourceText: string };
  clarifications: { id: string; question: string; because: string; options: string[]; sourceText: string }[];
  notFound: string[];
};

const FIGURE = { type: "object", properties: { value: { type: ["number", "null"] }, sourceText: { type: "string" } }, required: ["value", "sourceText"] };

const SCHEMA = {
  type: "object",
  properties: {
    societyNameOnDocument: { type: "string" },
    areas: {
      type: "array",
      items: {
        type: "object",
        properties: { area: { type: "string" }, minimumLights: FIGURE, preInstallKwhPerMonth: FIGURE, savingsPct: FIGURE },
        required: ["area", "minimumLights", "preInstallKwhPerMonth", "savingsPct"],
      },
    },
    pricingModel: { type: "string", enum: ["share", "fixed", "unknown"] },
    firsthingSharePct: FIGURE,
    societySharePct: FIGURE,
    fixedMonthlyFeeInr: FIGURE,
    unitElectricityRateInr: FIGURE,
    tolerancePct: FIGURE,
    termMonths: FIGURE,
    spareLights: FIGURE,
    lateFeePctPerMonth: FIGURE,
    lateFeeAfterMonths: FIGURE,
    signedOn: { type: "object", properties: { value: { type: "string" }, sourceText: { type: "string" } }, required: ["value", "sourceText"] },
    clarifications: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, question: { type: "string" }, because: { type: "string" }, options: { type: "array", items: { type: "string" } }, sourceText: { type: "string" } },
        required: ["id", "question", "because", "options", "sourceText"],
      },
    },
    notFound: { type: "array", items: { type: "string" } },
  },
  required: [
    "societyNameOnDocument", "areas", "pricingModel", "firsthingSharePct", "societySharePct", "fixedMonthlyFeeInr", "unitElectricityRateInr",
    "tolerancePct", "termMonths", "spareLights", "lateFeePctPerMonth", "lateFeeAfterMonths", "signedOn", "clarifications", "notFound",
  ],
};

const PROMPT = `You are reading a signed energy-savings agreement between FirsThing (BlueStonez Trailblazzer Pvt. Ltd.) and a housing society. Return the commercial terms exactly as the agreement states them.

Rules:
- Every figure has "value" and "sourceText". "sourceText" is the exact words you read it from, copied verbatim. If the agreement does not state a figure, value is null, sourceText is "", and the figure's name goes in notFound.
- Never calculate or convert a figure the agreement does not print. If it states pre-installation consumption per month, return that monthly number; if it states it only per day, put the figure in a clarification instead of converting.
- One entry in "areas" per area or circuit the agreement names (e.g. "basement parking area"), with its minimum (or agreed) number of lights, its pre-installation consumption per month, and its agreed saving percentage.
- A revenue share is a share OF someone. "FirsThing will receive 42% of the savings" is firsthingSharePct 42. "The society retains 58%" is societySharePct 58. Never assume which party a bare percentage belongs to — ask.
- pricingModel is "share" when FirsThing is paid a percentage of the saving, "fixed" when it is paid a fixed monthly amount, "unknown" when the agreement does not say.
- tolerancePct is the ± band within which the agreed saving holds (e.g. "±5%" is 5).
- lateFeePctPerMonth is the late-payment charge as a % of the unpaid amount per month, only if the agreement states one. lateFeeAfterMonths only if it says late fees start after some number of late months.
- signedOn.value is the date the agreement was signed or executed, as YYYY-MM-DD, only if printed unambiguously; otherwise "" and a clarification.
- When something is genuinely unclear (two figures that disagree, a percentage with no party, an ambiguous date), add a clarification: a short plain question, why it matters, the candidate answers, and the surrounding text. Do not guess.`;

export async function extractAgreement(params: { base64: string; mimeType: string }): Promise<ExtractedAgreement> {
  return withModelFallback(async (model) => {
    const interaction = await gemini().interactions.create({
      model,
      input: [
        { type: "text", text: PROMPT },
        { type: "document", data: params.base64, mime_type: params.mimeType },
      ],
      response_format: { type: "text", mime_type: "application/json", schema: SCHEMA },
    });
    if (!interaction.output_text) throw new Error("Gemini returned no output");
    return JSON.parse(interaction.output_text) as ExtractedAgreement;
  });
}
