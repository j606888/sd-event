import { beforeEach, describe, expect, it, vi } from "vitest";

type Sent = { to: string[]; subject: string; html: string };

// lib/email.ts 在載入時讀 RESEND_API_KEY 並建立 client，所以要在 import 之前設好、換成假的 Resend
const sent = vi.hoisted(() => {
  process.env.RESEND_API_KEY = "test";
  return [] as Sent[];
});

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async (mail: Sent) => {
        sent.push(mail);
        return { error: null };
      },
    };
    batch = {
      send: async (mails: Sent[]) => {
        sent.push(...mails);
        return { error: null };
      },
    };
  },
}));

const {
  sendNewRegistrationNotificationEmail,
  sendPasswordResetEmail,
  sendPaymentConfirmedEmail,
  sendRefundedEmail,
  sendRegistrationSuccessEmail,
  sendTeamInvitationEmail,
} = await import("./email");

beforeEach(() => {
  sent.length = 0;
});

describe("registrant emails follow the registration's locale", () => {
  it("writes the registration email in English and escapes the event title", async () => {
    await sendRegistrationSuccessEmail({
      to: "a@example.com",
      registrationKey: "key1",
      eventTitle: "Salsa <Night>",
      locale: "en",
    });
    expect(sent[0].subject).toBe("[Pending] Registration received: Salsa <Night>");
    expect(sent[0].html).toContain("Thanks for registering for “Salsa &lt;Night&gt;”!");
    expect(sent[0].html).toContain("/registration-success/key1");
    expect(sent[0].html).not.toMatch(/[一-鿿]/);
  });

  it("keeps the original Chinese wording", async () => {
    await sendRegistrationSuccessEmail({ to: "a@example.com", registrationKey: "key1", locale: "zh-TW" });
    expect(sent[0].subject).toBe("[確認中] 您已成功報名活動");
    expect(sent[0].html).toContain("感謝您報名活動！");
  });

  it("formats the event date in the recipient's language", async () => {
    const event = {
      to: "a@example.com",
      registrationKey: "key1",
      eventTitle: "Bachata Party",
      eventStartAt: "2026-04-03T12:00:00.000Z",
      eventEndAt: "2026-04-03T15:00:00.000Z",
      eventLocation: { name: "Studio & Bar", googleMapUrl: null },
    };
    await sendPaymentConfirmedEmail({ ...event, locale: "en" });
    await sendPaymentConfirmedEmail({ ...event, locale: "zh-TW" });
    expect(sent[0].html).toContain("Time: Fri, Apr 3");
    expect(sent[0].html).toContain("Venue: Studio &amp; Bar");
    expect(sent[1].html).toContain("時間：4月3日 (五)");
    expect(sent[1].html).toContain("地點：Studio &amp; Bar");
  });

  it("lists each day with its own venue instead of the event-level time and venue", async () => {
    const tainan = { id: 18, name: "Baila’more Studio", address: "臺南市中西區民族路二段45號2樓", googleMapUrl: "https://maps.example/tn" };
    const kaohsiung = { id: 17, name: "Social Hub", address: "高雄市三民區大昌二路67號", googleMapUrl: null };
    await sendPaymentConfirmedEmail({
      to: "a@example.com",
      registrationKey: "key1",
      locale: "zh-TW",
      eventTitle: "Salsa Workshop",
      eventStartAt: "2026-11-29T06:00:00.000Z",
      eventEndAt: "2026-11-30T15:00:00.000Z",
      eventLocation: kaohsiung,
      ticketNames: ["Full Pass"],
      scheduleItems: [
        { id: 79, name: "Son Intensive", startAt: "2026-11-29T06:00:00.000Z", endAt: "2026-11-29T08:00:00.000Z", location: tainan },
        { id: 82, name: "Mini Social", startAt: "2026-11-30T13:30:00.000Z", endAt: "2026-11-30T15:00:00.000Z", location: kaohsiung, gift: true },
      ],
    });
    const html = sent[0].html;
    expect(html).toContain("你的票券：Full Pass");
    expect(html).toContain("11/29（日）");
    expect(html).toContain("Baila’more Studio");
    expect(html).toContain("臺南市中西區民族路二段45號2樓");
    expect(html).toContain("14:00–16:00");
    expect(html).toContain("（票券附贈）");
    expect(html.indexOf("Baila’more Studio")).toBeLessThan(html.indexOf("Social Hub"));
    expect(html).not.toContain("活動資訊：");
    expect(html).not.toContain("時間：");
  });

  it("writes a multi-day event time as start day and time to end day and time", async () => {
    await sendPaymentConfirmedEmail({
      to: "a@example.com",
      registrationKey: "key1",
      locale: "zh-TW",
      eventStartAt: "2026-11-29T06:00:00.000Z",
      eventEndAt: "2026-11-30T15:00:00.000Z",
      eventLocation: { name: "Social Hub", googleMapUrl: null },
    });
    expect(sent[0].html).toContain("時間：11月29日 (日) 14:00 ~ 11月30日 (一) 23:00");
  });

  it("bolds the refunded amount", async () => {
    await sendRefundedEmail({
      to: "a@example.com",
      registrationKey: "key1",
      amount: 1200,
      eventTitle: "Zouk Weekend",
      locale: "en",
    });
    expect(sent[0].html).toContain(
      "refunded your payment of <strong>NT$ 1,200</strong> for “Zouk Weekend”."
    );
  });
});

describe("team emails follow each recipient's locale", () => {
  it("renders each organizer's notification in their own language", async () => {
    await sendNewRegistrationNotificationEmail(
      [
        { email: "zh@example.com", locale: "zh-TW" },
        { email: "en@example.com", locale: "en" },
      ],
      {
        eventId: 9,
        eventTitle: "Salsa Night",
        contactName: "Ana",
        contactPhone: null,
        contactEmail: "ana@example.com",
        attendees: [
          { name: "Ana", role: "Follower" },
          { name: "Ben", role: "Not sure" },
        ],
        itemNames: ["Full Pass", "Party"],
        tierName: "Early bird",
        paymentMethod: "Bank Transfer",
        totalAmount: 2400,
        couponCode: "VIP",
        discountAmount: 200,
      }
    );
    const [zh, en] = sent;
    expect(zh.subject).toBe("[新報名] Salsa Night — Ana");
    expect(zh.html).toContain("票種：Full Pass、Party（Early bird）");
    expect(zh.html).toContain("Ben（不確定）");
    expect(en.subject).toBe("[New registration] Salsa Night — Ana");
    expect(en.html).toContain("Tickets: Full Pass, Party (Early bird)");
    expect(en.html).toContain("Amount: NT$ 2,400 (coupon VIP, NT$ 200 off)");
    expect(en.html).toContain("Attendees (2):");
    expect(en.html).not.toMatch(/[一-鿿]/);
  });

  it("falls back to a generic inviter name and shows the role", async () => {
    await sendTeamInvitationEmail(
      "new@example.com",
      { teamName: "Salsa Crew", inviterName: null, role: "staff" },
      "en"
    );
    expect(sent[0].subject).toBe("[Team invite] A team admin invited you to join “Salsa Crew”");
    expect(sent[0].html).toContain("Role: <strong>Check-in staff</strong>");
  });
});

describe("password reset email", () => {
  it("puts the token after # so it never reaches server logs", async () => {
    await sendPasswordResetEmail("a@example.com", "tok_en-123", "zh-TW");
    expect(sent[0].to).toEqual(["a@example.com"]);
    expect(sent[0].subject).toBe("[SD Event] 設定新密碼");
    expect(sent[0].html).toContain('/reset-password#tok_en-123"');
    expect(sent[0].html).toContain("連結 60 分鐘內有效");
  });

  it("is written in English for English users", async () => {
    await sendPasswordResetEmail("a@example.com", "tok", "en");
    expect(sent[0].subject).toBe("[SD Event] Set a new password");
    expect(sent[0].html).not.toMatch(/[一-鿿]/);
  });
});
