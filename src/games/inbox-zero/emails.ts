export type Folder = "action" | "meetings" | "hr" | "junk";
export interface Email { id: number; from: string; subject: string; folder: Folder; tier: 1 | 2 | 3 }

const E = (tier: 1 | 2 | 3, folder: Folder, from: string, subject: string) => ({ tier, folder, from, subject });

/**
 * Rules, in order (the player sees these):
 *   1. Outside sender, not @work.biz        -> Junk, whatever it says
 *   2. Names a specific time to show up     -> Meetings
 *   3. From hr@work.biz                     -> HR
 *   4. Anything else                        -> Action
 * tests/unit/inbox-zero.test.ts checks every sender against rules 1 and 3.
 */
export const EMAILS: Email[] = [
  // Tier 1: one obvious signal
  E(1, "junk", "winner@prize-zone.net", "You have won a second printer"),
  E(1, "junk", "deals@tonerwarehouse.net", "TONER. TONER. TONER."),
  E(1, "junk", "prince@royal-funds.org", "Confidential inheritance (yours)"),
  E(1, "junk", "bot@crypto-lunch.io", "Get paid in sandwiches"),
  E(1, "junk", "sales@standingdesks.shop", "Sitting is over"),
  E(1, "meetings", "calendar@work.biz", "Standup, 9:00 AM (sitting permitted)"),
  E(1, "meetings", "linda@work.biz", "Quick sync, Tuesday 2:00 PM"),
  E(1, "meetings", "calendar@work.biz", "Pre-meeting for Thursday's meeting, 10:30 AM"),
  E(1, "meetings", "gary@work.biz", "Brainstorm, Friday 4:45 PM. Sorry"),
  E(1, "meetings", "calendar@work.biz", "All-hands, Monday 8:00 AM"),
  E(1, "hr", "hr@work.biz", "New policy on microwaved fish"),
  E(1, "hr", "hr@work.biz", "Your badge photo has been flagged"),
  E(1, "hr", "hr@work.biz", "Reminder: feelings go in the portal"),
  E(1, "hr", "hr@work.biz", "Updated definition of 'casual'"),
  E(1, "hr", "hr@work.biz", "About your out-of-office message"),
  E(1, "action", "boss@work.biz", "Need the numbers. Any numbers"),
  E(1, "action", "it@work.biz", "Your password expires in 4 minutes"),
  E(1, "action", "linda@work.biz", "Please unsend whatever you sent"),
  E(1, "action", "gary@work.biz", "Who approved the inflatable?"),
  E(1, "action", "finance@work.biz", "Explain this $340 stapler"),
  // Tier 2: tone points one way, the rule another
  E(2, "junk", "ceo@w0rk.biz", "Urgent: buy 40 gift cards"),
  E(2, "junk", "hr@work-benefits.net", "Your benefits are expiring"),
  E(2, "junk", "it@helpdesk-work.com", "Verify your password to keep it"),
  E(2, "junk", "invite@webinar-hub.com", "Webinar on webinars, 3:00 PM"),
  E(2, "junk", "recruiter@betterjobs.co", "Are you happy? Be honest"),
  E(2, "meetings", "boss@work.biz", "Got a sec? My office, 4:55 PM"),
  E(2, "meetings", "facilities@work.biz", "Cake in the kitchen, 3:15 PM"),
  E(2, "meetings", "gary@work.biz", "Fantasy league draft, noon, Room B"),
  E(2, "meetings", "it@work.biz", "Mandatory phishing drill, 11:00 AM"),
  E(2, "meetings", "linda@work.biz", "Goodbye lunch for Steve, 12:30 PM"),
  E(2, "hr", "hr@work.biz", "ACTION REQUIRED: enjoy your weekend"),
  E(2, "hr", "hr@work.biz", "We need to talk about the chair races"),
  E(2, "hr", "hr@work.biz", "Congratulations on your anniversary (3 yrs late)"),
  E(2, "hr", "hr@work.biz", "Someone reported your playlist"),
  E(2, "hr", "hr@work.biz", "Survey: how anonymous do you feel?"),
  E(2, "action", "boss@work.biz", "Re: Re: Re: Fwd: Re: this"),
  E(2, "action", "facilities@work.biz", "Is this your tuna?"),
  E(2, "action", "steve@work.biz", "I quit. Also where's the good tape"),
  E(2, "action", "calendar@work.biz", "Meeting cancelled. Use the time wisely"),
  E(2, "action", "finance@work.biz", "Re: 'emotional support' expense"),
  // Tier 3: deliberately misleading
  E(3, "junk", "calendar@work.biz.co", "Performance review, 9:00 AM sharp"),
  E(3, "junk", "boss@vvork.biz", "Where are you? Reply now"),
  E(3, "junk", "hr@worrk.biz", "Final notice regarding your conduct"),
  E(3, "junk", "gary@gmial.com", "It's Gary from work. New address"),
  E(3, "junk", "payroll@work.bizz", "Direct deposit failed. Confirm account"),
  E(3, "junk", "linda@work-biz.com", "Quick sync, Wednesday 2:00 PM"),
  E(3, "meetings", "hr@work.biz", "Trust fall refresher, Thursday 1:00 PM"),
  E(3, "meetings", "hr@work.biz", "Your exit interview, 5:00 PM (routine)"),
  E(3, "meetings", "boss@work.biz", "Not a meeting. Come by at 2:30 PM"),
  E(3, "meetings", "finance@work.biz", "Budget is gone. Conference A, 9:15 AM"),
  E(3, "meetings", "hr@work.biz", "Mindfulness hour, 6:45 AM"),
  E(3, "hr", "hr@work.biz", "Re: your meeting about meetings"),
  E(3, "hr", "hr@work.biz", "You may already be a winner (Employee of the Month)"),
  E(3, "hr", "hr@work.biz", "Free money (your 401k)"),
  E(3, "hr", "hr@work.biz", "Calendar etiquette, a 40-page guide"),
  E(3, "action", "it@work.biz", "Do NOT click the last email"),
  E(3, "action", "steve@work.biz", "HR said to ask you"),
  E(3, "action", "linda@work.biz", "We should have a meeting sometime"),
  E(3, "action", "gary@work.biz", "FREE printer (take it, please)"),
  E(3, "action", "boss@work.biz", "Circle back when convenient (now)"),
].map((e, id) => ({ ...e, id })) as Email[];
