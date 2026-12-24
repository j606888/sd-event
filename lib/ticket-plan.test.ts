import { describe, expect, it } from "vitest";
import {
  alignPlanPrices,
  compileTicketPlan,
  createDefaultTicketPlan,
  pairPrice,
  parseTicketPlan,
  planSteps,
  rateToPercentOff,
  resolvePlanStep,
  setPlanShape,
  spliceTierPrices,
  syncDayPasses,
  type PlanLabels,
  type TicketPlan,
} from "./ticket-plan";

const labels: PlanLabels = {
  groupTitles: { full: "Full Pass", day: "Day Pass", classes: "單堂課", parties: "Party", entry: "入場票" },
  tierNames: { superEarly: "Super Early Bird", early: "Early Bird", door: "一般／現場" },
  fullPass: "Full Pass",
  dayPass: (n) => `Day ${n} Pass`,
  partyEntry: "Party 入場",
  pairName: (base) => `雙人 ${base}`,
  bundleNote: "一組 2 人",
  earlyName: "1+1 早鳥票",
};

let seq = 0;
const newKey = () => `k${++seq}`;

function workshop(): TicketPlan {
  const plan = createDefaultTicketPlan({
    kind: "workshop",
    dayDates: ["12/12（六）", "12/13（日）"],
    tierEnds: ["2026-11-08", "2026-11-29"],
    labels,
    newKey,
  });
  return {
    ...plan,
    day: { ...plan.day, enabled: true },
    classes: {
      enabled: true,
      tiered: false,
      tickets: [
        { key: "c1", name: "Body Movement", note: "14:00–15:00", prices: [800], day: 1 },
        { key: "c2", name: "Musicality", note: "13:00–14:15", prices: [800], day: 2 },
      ],
    },
    parties: {
      enabled: true,
      tiered: false,
      tickets: [{ key: "p1", name: "Saturday Night Party", note: "12/12 21:00", prices: [600] }],
    },
  };
}

describe("compileTicketPlan", () => {
  it("splits a workshop into Full Pass / Day Pass / classes / parties blocks", () => {
    const compiled = compileTicketPlan(workshop());
    expect(compiled.groups.map((g) => [g.key, g.selectionMode, g.required])).toEqual([
      ["full", "single", false],
      ["day", "single", false],
      ["classes", "multiple", false],
      ["parties", "multiple", false],
    ]);
    // Full Pass 含 Party → 鎖住 Day Pass、單堂課、Party
    expect(compiled.exclusions).toEqual([
      ["full", "day"],
      ["full", "classes"],
      ["full", "parties"],
    ]);
  });

  it("does not lock parties when the Full Pass excludes them", () => {
    const plan = workshop();
    plan.full.includesParty = false;
    expect(compileTicketPlan(plan).exclusions).not.toContainEqual(["full", "parties"]);
  });

  it("writes one price per tier, repeating the price for same-price tickets", () => {
    const compiled = compileTicketPlan(workshop());
    const full = compiled.items.find((i) => i.key === "full")!;
    expect(full.prices.map((p) => p.amount)).toEqual([3000, 3500, 4000]);
    expect(full.amount).toBe(4000);
    expect(full.flat).toBe(false);
    // 單堂課不分階段：每段都寫同價（進階模式才不會警告缺價），畫面上當成單一價
    const cls = compiled.items.find((i) => i.key === "c1")!;
    expect(cls.prices.map((p) => p.amount)).toEqual([800, 800, 800]);
    expect(cls.flat).toBe(true);
    expect(cls.amount).toBe(800);
    expect(cls.name).toBe("Day 1 · Body Movement");
    expect(cls.description).toBe("14:00–15:00");
  });

  it("sells the early-bird bundle only in its tier", () => {
    const plan = workshop();
    plan.early.enabled = true;
    const early = compileTicketPlan(plan).items.find((i) => i.key === "early")!;
    expect(early.seatCount).toBe(2);
    expect(early.groupKey).toBe("full");
    expect(early.prices.map((p) => p.available)).toEqual([true, false, false]);
  });

  it("makes the only block required for a pure party", () => {
    const plan = createDefaultTicketPlan({
      kind: "party",
      dayDates: [],
      tierEnds: ["2026-11-08", "2026-11-29"],
      labels,
      newKey,
    });
    const compiled = compileTicketPlan(plan);
    expect(compiled.groups).toHaveLength(1);
    expect(compiled.groups[0]).toMatchObject({ key: "entry", required: true });
    expect(compiled.items.map((i) => i.key)).toEqual(["entry"]);
  });

  it("drops tiers and per-tier prices for a single price", () => {
    const plan = alignPlanPrices({ ...workshop(), tiered: false, tiers: [] });
    const compiled = compileTicketPlan(plan);
    expect(compiled.tiers).toEqual([]);
    expect(compiled.items.every((i) => i.prices.length === 0)).toBe(true);
  });
});

describe("single-class workshop", () => {
  const fresh = (dayDates = ["1/16（六）"]) =>
    createDefaultTicketPlan({ kind: "workshop", dayDates, tierEnds: ["2026-12-31", "2027-01-10"], labels, newKey });

  it("asks nothing else until the question is answered", () => {
    expect(planSteps(fresh())).toEqual(["type", "shape", "review"]);
  });

  it("sells one required, tiered ticket and only asks for its price", () => {
    const plan = setPlanShape(fresh(), true, "課程票");
    expect(planSteps(plan)).toEqual(["type", "shape", "price", "review"]);
    const compiled = compileTicketPlan(plan);
    expect(compiled.groups).toMatchObject([{ key: "classes", required: true }]);
    expect(compiled.items).toHaveLength(1);
    expect(compiled.items[0]).toMatchObject({ name: "課程票", amount: 800, flat: false });
    expect(compiled.items[0].prices.map((p) => p.amount)).toEqual([600, 700, 800]);
    expect(compiled.exclusions).toEqual([]);
    expect(parseTicketPlan(JSON.parse(JSON.stringify(plan)))?.single).toBe(true);
  });

  it("ignores Full Pass, parties and extra classes without losing them", () => {
    const plan = setPlanShape(workshop(), true, "課程票");
    expect(compileTicketPlan(plan).items.map((i) => [i.key, i.name])).toEqual([["c1", "Body Movement"]]);
    const back = compileTicketPlan(setPlanShape(plan, false, "課程票"));
    expect(back.items.map((i) => i.key)).toEqual(["full", "day-1", "day-2", "c1", "c2", "p1"]);
  });

  it("keeps a saved ticket as one of the classes when more are added", () => {
    const plan = { ...setPlanShape(fresh(), true, "課程票"), ids: { tiers: {}, groups: {}, items: { single: 7 } } };
    const many = setPlanShape(plan, false, "課程票");
    expect(many.classes.enabled).toBe(true);
    expect(many.classes.tickets.map((t) => t.key)).toEqual(["single"]);
  });

  it("drops the ticket it made if it was never saved", () => {
    const many = setPlanShape(setPlanShape(fresh(), true, "課程票"), false, "課程票");
    expect(many.classes).toMatchObject({ enabled: false, tickets: [] });
    expect(parseTicketPlan(JSON.parse(JSON.stringify(many)))).not.toBeNull();
  });
});

describe("planSteps", () => {
  it("only asks about Day Passes for a workshop of two days or more", () => {
    const one = { kind: "workshop" as const, days: 1, single: false };
    expect(planSteps(one)).not.toContain("day");
    expect(planSteps({ ...one, days: 2 })).toContain("day");
    expect(planSteps({ ...one, day: { enabled: true } })).toContain("day");
  });

  it("treats plans saved before the question existed as several classes", () => {
    const steps = planSteps({ kind: "workshop", days: 2, ids: { tiers: {}, groups: {}, items: {} } });
    expect(steps).toEqual(["type", "shape", "tiers", "full", "day", "classes", "party", "special", "review"]);
  });

  it("does not ask parties and festivals about a single class", () => {
    expect(planSteps({ kind: "party", days: 1 })).toEqual(["type", "tiers", "party", "special", "review"]);
    expect(planSteps({ kind: "festival", days: 3 })).toEqual(["type", "tiers", "full", "day", "classes", "party", "special", "review"]);
  });

  it("moves on to the next question when the current one disappears", () => {
    const steps = planSteps({ kind: "workshop", days: 1, single: false });
    expect(resolvePlanStep(steps, "day")).toBe("classes");
  });
});

describe("price helpers", () => {
  it("computes pair prices and coupon percentages from 折數", () => {
    expect(pairPrice(3000, 9)).toBe(5400);
    expect(rateToPercentOff(9)).toBe(10);
    expect(rateToPercentOff(8.5)).toBe(15);
  });

  it("keeps each ticket's prices in step when a tier is inserted or removed", () => {
    const plan = workshop();
    const inserted = spliceTierPrices(plan, 1, "insert");
    expect(inserted.full.ticket.prices).toEqual([3000, 3500, 3500, 4000]);
    expect(inserted.classes.tickets[0].prices).toEqual([800]);
    const removed = spliceTierPrices(plan, 0, "remove");
    expect(removed.full.ticket.prices).toEqual([3500, 4000]);
  });

  it("keeps a day's pass when the day count changes", () => {
    const plan = workshop();
    plan.day.tickets[0].prices = [1, 2, 3];
    const three = syncDayPasses({ ...plan, days: 3 }, ["a", "b", "c"], labels.dayPass);
    expect(three.day.tickets.map((t) => t.key)).toEqual(["day-1", "day-2", "day-3"]);
    expect(three.day.tickets[0].prices).toEqual([1, 2, 3]);
  });
});

describe("parseTicketPlan", () => {
  it("accepts a plan built by the wizard and strips server ids", () => {
    const plan = { ...workshop(), ids: { tiers: {}, groups: {}, items: { full: 1 } } };
    const parsed = parseTicketPlan(JSON.parse(JSON.stringify(plan)));
    expect(parsed).not.toBeNull();
    expect(parsed!.ids).toBeUndefined();
  });

  it("rejects tier deadlines that go backwards", () => {
    const plan = workshop();
    plan.tiers[1].endsAt = "2026-11-01";
    expect(parseTicketPlan(plan)).toBeNull();
  });

  it("rejects a plan with no tickets at all", () => {
    const plan = workshop();
    plan.full.enabled = false;
    plan.day.enabled = false;
    plan.classes.enabled = false;
    plan.parties.enabled = false;
    expect(parseTicketPlan(plan)).toBeNull();
  });

  it("rejects price lists that don't match the tiers", () => {
    const plan = workshop();
    plan.full.ticket.prices = [3000, 3500];
    expect(parseTicketPlan(plan)).toBeNull();
  });

  it("rejects blank class names", () => {
    const plan = workshop();
    plan.classes.tickets[0].name = "  ";
    expect(parseTicketPlan(plan)).toBeNull();
  });

  it("drops untitled tickets left in a section that was switched back to 不賣", () => {
    const plan = workshop();
    plan.classes = { ...plan.classes, enabled: false, tickets: [{ key: "c-blank", name: "", note: "", prices: [800] }] };
    plan.parties = { ...plan.parties, enabled: false, tickets: [{ key: "p-blank", name: "", note: "", prices: [500] }] };
    const parsed = parseTicketPlan(JSON.parse(JSON.stringify(plan)));
    expect(parsed).not.toBeNull();
    expect(parsed!.classes.tickets).toEqual([]);
    expect(parsed!.parties.tickets).toEqual([]);
  });
});
