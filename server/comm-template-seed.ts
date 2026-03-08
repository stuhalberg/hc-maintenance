import { db } from "./db";
import { commTemplates } from "@shared/schema";

const COMM_TEMPLATE_CATEGORY_ORDER = ["Reservations", "Payments & Cancellations", "Guest Communication", "Local Info & Troubleshooting"];

interface SeedSection {
  slug: string;
  title: string;
  category: string;
  sortOrder: number;
  content: any[];
}

const sections: SeedSection[] = [
  {
    slug: "default-available-unavailable",
    title: "Default Available / Unavailable",
    category: "Reservations",
    sortOrder: 0,
    content: [
      { type: "template", label: "Available — Standard Response", text: "Hey ,\n\nThank you for your interest in our cabin!\n\nYou can check availability, generate quotes, and complete your booking directly from the cabin's webpage. Just input your dates on the right-hand side of the webpage OR press the \"Get my quote\" on the bottom if on the mobile version. To reserve your dates, we require a 50% deposit. You will then be asked to pay the remaining 50%, 30 days prior to your stay.\n\nIf you have any further questions, feel free to email me anytime.\n\nWe look forward to hosting you!!\n\nThank you,\nMatt with Heaven's Cabins" },
      { type: "template", label: "Rates Inquiry", text: "Rates vary almost daily. The only way to get an accurate price would be to enter in your dates on a cabin's webpage." },
      { type: "template", label: "Unavailable", text: "Unfortunately, the cabin is unavailable for the dates you requested. If your dates are flexible, please check our calendar for available dates. Or, feel free to take a look at our other cabins to see if any of those are available for your requested dates. (All our calendars are up to date)" },
    ],
  },
  {
    slug: "early-late-check-in-out",
    title: "Early / Late Check-in & Check-out",
    category: "Reservations",
    sortOrder: 1,
    content: [
      { type: "template", label: "Maybe Early Check-in", text: "We have guests checking out the same day you check in and we need to give the cleaning company sufficient time to get the cabin ready for you. So, it all depends on their schedule. We would need you to reach out the day of your arrival around 1PM. At that time, we will do our best to let you know as soon as the cabin is ready. If we can get you in early, we would be happy to, but we cannot make any promises." },
      { type: "template", label: "No Early Check-in", text: "We are sorry but we will not be able to accommodate an early check in. We have guests checking out the same day you check in and we need to give the cleaning company sufficient time to get the cabin ready for you." },
      { type: "template", label: "No Late Check-out", text: "We are sorry but we will not be able to accommodate a late check out. We have guests checking in the same day you check out and we need to give the cleaning company sufficient time to get the cabin ready for them." },
      { type: "template", label: "Day-of Early Check-in", text: "An early check-in cannot be confirmed until your day of arrival as it all depends on our cleaning company and maintenance schedule. We would need you to reach out the day of your arrival around 1PM. At that time, we will do our best to let you know as soon as the cabin is ready. If we can get you in early, we would be happy to, but we cannot make any promises." },
      { type: "template", label: "Cleaners Done, Not Inspected", text: "The cleaners are done but the cabin has not been inspected. Not all cleans are inspected so feel free to head over. Just be aware, an inspector with the cleaning company might stop by." },
    ],
  },
  {
    slug: "underage-exception",
    title: "Underage Exception",
    category: "Reservations",
    sortOrder: 2,
    content: [
      { type: "template", text: "We would be willing to make an exception to our minimum age requirement for you if you could agree to a fully refundable damage deposit of $300. This would be refunded after the stay has ended as long as the cabin is left in an acceptable manner and check out instructions are followed. This is not a part of our normal process, so we request you reach back out to us after your stay as a reminder to process the refund. Go ahead and complete your booking and we will add this charge after the reservation comes through. Let me know if you have any questions." },
    ],
  },
  {
    slug: "minimum-night-exemption",
    title: "Minimum Night Exemption / Manual Reservation",
    category: "Reservations",
    sortOrder: 3,
    content: [
      { type: "template", label: "Granting Exception", text: "We would be ok granting an exception to our minimum night requirement for these dates.\n\nThe total cost is $5,524.88. I would have to add your reservation manually. I would just need:\n\nName\nEmail\nPhone number\nBilling address\n\nWe will then send you an email with directions on how to log into your guest payment portal and add a card to your profile.\n\nLet us know if you have any questions." },
    ],
  },
  {
    slug: "large-groups",
    title: "Large Groups / Multiple Cabins",
    category: "Reservations",
    sortOrder: 4,
    content: [
      { type: "template", label: "No Events / Large Gatherings", text: "Also, just an FYI, we do not allow events/large gatherings at our cabins. So, having both cabins gathered at a single location would not be allowed." },
      { type: "template", label: "No Weddings / Events", text: "Just a heads up—our cabins do not allow events or large gatherings. This means weddings, vow renewals, or similar events with anyone beyond the cabin's maximum guest occupancy would not be permitted. Furniture on the decks also cannot be moved. If your group will simply be staying within the cabin's occupancy limits and not hosting an event, that would be fine." },
    ],
  },
  {
    slug: "extra-person-guest-count",
    title: "Extra Person / Guest Count",
    category: "Reservations",
    sortOrder: 5,
    content: [
      { type: "template", label: "Extra Child", text: "The extra child won't be a problem. Just be advised we cannot provide any additional sleeping arrangements or linens. So please plan accordingly." },
      { type: "template", label: "Guest Count Update", text: "There is no need to update the guest count as long as you are at or below the max guest count for the cabin. For this cabin the max guest count 12. Our cabins are prepared for full occupancy every time. Guest count also has no effect on price. Let me know if you have any questions." },
    ],
  },
  {
    slug: "extending-stay",
    title: "Extending Stay",
    category: "Reservations",
    sortOrder: 6,
    content: [
      { type: "template", text: "The total cost to add the 1 nights would be $549.66. Once you give me the go ahead, I will update your reservation and process a payment for 50% of the above amount using the card on file from your first payment. The other 50% would be added to your final payment. Let me know what you want to do." },
    ],
  },
  {
    slug: "discounts",
    title: "Discounts",
    category: "Reservations",
    sortOrder: 7,
    content: [
      { type: "template", label: "Military Discount (Short Stay)", text: "We do a 5% discount off the base nightly rate for military. This would be applied after you complete your booking. Just notate the discount offer in the comments section when completing the booking." },
      { type: "template", label: "No Returning Guest Discount", text: "I am sorry but we do not offer returning guest discounts. You can book on our website and save money booking that way versus VRBO." },
      { type: "template", label: "Military Discount (7+ Night Stay)", text: "If you have a stay of less than 7 nights, we do a 5% discount off the base nightly rate for military. For stays of 7+ nights there is a 10% discount built into the system (Unfortunately, the system does not populate a separate line item showing the discount). This is the largest discount we offer, and we do not double up discounts. If applicable, the military discount would be applied after you complete your booking. Just let us know to apply it in the comments section during the checkout process. Let us know if you have any questions." },
      { type: "template", label: "10% Auto Discount (7+ Nights)", text: "The 10% discount for stays of 7 or more nights is built into the system and is automatically applied. Unfortunately, the system does not populate a separate line item showing the discount. If you generated a quote for 6 nights and then for 7 nights you can see the price difference is minimal. The 10% typically equates to about a free night." },
      { type: "template", label: "Only 10% Discount Available", text: "The only discount we offer is a 10% discount for stays of 7 or more nights, which is built into the system and is automatically applied. Unfortunately, the system does not populate a separate line item showing the discount. If you generated a quote for 6 nights and then for 7 nights you can see the price difference is minimal. The 10% typically equates to about a free night." },
    ],
  },
  {
    slug: "payment-details",
    title: "Payment Details",
    category: "Payments & Cancellations",
    sortOrder: 8,
    content: [
      { type: "template", label: "Balance Due Reminder", text: "Your balance of $2,675 is due 6/16. Our system will auto draft the card on file (Visa 7086) on the due date. Our system will send you a reminder email 3 days prior. In this email are directions on how to change the payment method on file if need be. If you like, you can also process the payment manually early. Hope this helps." },
      { type: "template", label: "Payment Processed", text: "I processed the payment. I emailed you an update showing the payment was applied. More info regarding your stay will be sent as your stay gets closer." },
      { type: "template", label: "Guest Portal — Pay Balance", text: "I just sent you an email with directions on how to log into your guest payment portal. There you can pay the remaining balance and update the card on file if need be. FYI: if you are looking to make a partial payment, I would have to do that on my end. You can only process a full payment in the portal. I would just need to know how much and on which card you want it on." },
      { type: "template", label: "Guest Portal — Update Card", text: "I just sent you an email with directions on how to log into your guest payment portal. There you can update the card on file." },
    ],
  },
  {
    slug: "refund-rebooking",
    title: "Refund from Rebooking During Non-Refundable Period",
    category: "Payments & Cancellations",
    sortOrder: 9,
    content: [
      { type: "template", text: "Hey GUEST,\n\nYes, your dates were rebooked. The rates were discounted. Here is the breakdown on the refund.\n\nOf your $718.96 in the base nightly rate, we were able to recoup $622.50. This means you are still liable for $96.46 ($718.86 – 622.50) plus taxes and fees for a total of $115.28. You paid $524.65. I processed a refund for $409.37 ($524.65 - $115.28).\n\nI hope this makes sense. Let me know if you have any questions.\n\nThank you, Matt" },
    ],
  },
  {
    slug: "cancelation-non-refundable",
    title: "Cancellation (Non-Refundable Period)",
    category: "Payments & Cancellations",
    sortOrder: 10,
    content: [
      { type: "template", label: "Check Back Later", text: "Checking to see if the dates get booked is not a part of our normal process. Please reach back out as the dates get closer to see if the dates got re-booked. You can also check the calendar on the cabin's webpage. If you see the dates are no longer showing as available, this is another way to know if the dates got booked. Let me know if you have any questions." },
      { type: "template", label: "Full Cancellation Response", text: "Hey GUEST_FIRST_NAME,\n\nIf you bought travel insurance, you may be able to file a claim with the insurance company for reimbursement.\n\nIf travel insurance was not purchased, since you are in the non-refundable period of our cancelation policy, the only thing we can do is open your dates for someone else to book. We would refund you whatever we are able to recoup but be advised there is a chance the days don't get booked and you wouldn't receive any refund, or it may just be a partial refund if only part of the days get booked. With such short notice we also often have to reduce rates to entice a last-minute booking.\n\nThis option would require you to request a cancellation within the booking platform.\n\nIt is not a part of our normal process to track these cancelations and subsequent rebooking's. So please reach out to us as your original reservation dates get closer. At that time, we will see what sort of refund you would be eligible for.\n\nLet us know if you have any questions.\n\nThank you,\nMatthew with Heaven's Cabins" },
    ],
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policy (VRBO / Website)",
    category: "Payments & Cancellations",
    sortOrder: 11,
    content: [
      { type: "template", text: "Hello ,\n\nCANCELLATIONS (nightly or weekly) – Cancellations or shortened stays that are made more than sixty (60) days prior to the arrival date will be fully refunded. Cancellations or changes that are made within sixty (60) days of the arrival date are non-refundable.\n\nTRAVEL INSURANCE – If cancellation is a concern, we do recommend the purchase of Cancellation Protection from CSA (Underwritten by Generali US Branch) - Protect your non-refundable payments should you have to cancel for a covered reason.\n\nCANCELLATIONS DUE TO WEATHER will not be permitted. Should snow or ice conditions be possible during the dates of your stay, we highly recommend 4 wheel drive or snow chains as they are very much needed on all our mountain roads when snow or ice are present.\n\nI hope this helps! Please feel free to let me know should you have any other questions.\n\nSincerely,\nMatt with Heaven's Cabins" },
    ],
  },
  {
    slug: "travel-insurance",
    title: "Travel Insurance",
    category: "Payments & Cancellations",
    sortOrder: 12,
    content: [
      { type: "heading", level: 3, text: "VRBO" },
      { type: "template", text: "Travel insurance is purchased through the website from a 3rd party insurance company. I copied a link to the help page below. Read the fine print so you understand exactly what is covered and not covered.\nhttps://help.vrbo.com/articles/About-Travel-insurance\n\nYou can go about adding it one of two ways. You can buy through Vrbo. Here is the link to their help page: https://help.vrbo.com/articles/About-Travel-insurance\nOr you can buy through us and our insurance agent. However, if purchased through us, we would not be able to insure Vrbo's service fee of $109. The cost to add it with us would be $63.61. I sent you an email with all the details of our policy." },
      { type: "heading", level: 3, text: "Website" },
      { type: "bullets", items: [
        "Frequently Asked Questions: https://www.generalitravelinsurance.com/content/dam/external/marketing/gr330-faqs.pdf",
        "Plan Details: https://www.csatravelprotection.com/certpolicy.do?product=GR330 — Fill in your Application Date and State of Residence. Product Name is: GR330",
        "Important Disclosures: https://www.generalitravelinsurance.com/customer/disclosures.html",
        "File A Claim: https://vacationrental-us.eclaims.csaclaims.com/",
      ]},
    ],
  },
  {
    slug: "service-template",
    title: "Service Call Template",
    category: "Guest Communication",
    sortOrder: 13,
    content: [
      { type: "template", label: "Vendor Service Request", text: "Hey Melanie.\n\nCan we set up a call service for today? Guests check in at 4:00. It is somewhat of an emergency.\n\nThe top of the water heater where the cold goes in is leaking and flooding the owners closet. Josh turned off the water off for now.\n\nWater heater is in the basement.\n\nCan you get there today and keep me posted on timing?\n\nHere is the cabin info.\nCompany: Heavens Cabins\nAddress: 944 Crooked Ridge Rd\nCabin name: Heavens Ridge\nDoor code: 2211 check mark or *" },
    ],
  },
  {
    slug: "lost-and-found",
    title: "Lost and Found",
    category: "Guest Communication",
    sortOrder: 14,
    content: [
      { type: "template", text: "We will follow up with the cleaning company. They have a relationship with the local UPS store. If found, they will drop off the item there and the UPS Store will call you for payment of shipping and packaging costs. Just an FYI, by the time the item gets dropped off (UPS drop off's take place every Wednesday) and the UPS Store (865-428-7225) calls you, it could take up to a week to get the call from them. Just want to set accurate timing expectations. I'll need the below info from you:" },
      { type: "bullets", items: [
        "Recipient Name:",
        "Phone number for UPS to call for payment:",
        "Mailing address for item:",
        "Email:",
      ]},
    ],
  },
  {
    slug: "review-request",
    title: "Review Request",
    category: "Guest Communication",
    sortOrder: 15,
    content: [
      { type: "template", text: "We trust you had a wonderful stay with us at Heaven's Cabins. Ensuring our guests have an exceptional experience is our top priority.\n\nWe're delighted to let you know that we've already left you a glowing 5-star review for your recent stay. If you were pleased with your experience and the amenities provided, we would greatly appreciate your support in sharing your positive feedback by leaving us a 5-star review as well. Your positive feedback holds tremendous value for us and serves as a key factor for prospective guests when making their decisions.\n\nIf, however, there were any aspects of your stay that didn't meet your expectations, we would greatly appreciate it if you could share your feedback with us via email at HeavensCabins@yahoo.com. We value constructive criticism and use it as an opportunity to enhance our guest experience.\n\nThank you for selecting Heaven's Cabins for your stay. We eagerly anticipate the opportunity to host you again in the future." },
    ],
  },
  {
    slug: "pet-service-animal",
    title: "Pet Response / Service Animal",
    category: "Guest Communication",
    sortOrder: 16,
    content: [
      { type: "template", label: "No Pets Allowed", text: "Unfortunately, we do not allow pets at any of our cabins, even if they are well trained. Primarily because of pet dander. We do strive to advertise a pet free home in particular to appeal to those with pet allergies (which include a few of my family members). And a secondary reason is due to having wood floors and leather furnishings that could possibly be damaged by a pets paws." },
      { type: "template", label: "Pet Exception (Owner Approved)", text: "We typically do not allow pets at any of our cabins however I spoke with the owners, and they are willing to make an exception in this case.\n\nWe do have some requests. The dog must be kenneled if left behind at the cabin. All pet waste must be picked up behind the dog outside. Please do not mention publicly (online reviews, social media, etc.) that we made an exception.\n\nWe would also require a fully refundable pet deposit of $300. This would be refunded after the stay has ended if the cabin is left in an acceptable manner and the cleaners do not mention anything about a dog (we get charged extra for additional cleaning if pets are present). This is not a part of our normal process, so we request to reach back out to us after your stay as a reminder to process the refund.\n\nFeel free to complete your reservation online. I will add in the $300 pet deposit to the reservation after it is made." },
      { type: "template", label: "Emotional Support Animal", text: "Under the ADA and Tennessee law, owners of public accommodations are not required to allow emotional support animals." },
      { type: "template", label: "Service Animal Questions", text: "Can you answer the below questions?\n\nIs the service dog required because of a disability?\nWhat work has the dog been trained to perform?\n\nJust so you are aware. Below are some notes about the service animal.\n\nPer ADA guidelines, service animals are not allowed to be left at the property unattended.\nThe service pet handler/owner is liable for any damages caused by the service animal.\nThe service pet handler/owner is required to pick up after the animal, both inside and outside." },
    ],
  },
  {
    slug: "baby-items-bedding",
    title: "Baby Items / Bedding / Mattress",
    category: "Guest Communication",
    sortOrder: 17,
    content: [
      { type: "heading", level: 3, text: "Baby Items" },
      { type: "template", text: "There is one pack n play as well as one highchair available in the cabin for use. Please note we do not provide linens for the pack n play so you will need to bring your own. Baby gates are permanently installed in all stairwells. If you have additional babies in your group or are in need of other baby items, we recommend Babyquip: www.babyquip.com/p/1415?a=054df51. You can rent almost any baby item you might need, and they will deliver and pick it up from the cabin for you." },
      { type: "heading", level: 3, text: "Bedding" },
      { type: "template", text: "We use a hotel-style triple-sheeting system on all beds. The sheets and pillowcases are freshly washed for every guest, and the comforter is enclosed between clean layers so it never touches bare skin.\n\nFor that reason, comforters are not washed after every stay, but they are cleaned routinely and immediately if there's ever a need. This approach is widely used in the hospitality industry and allows us to maintain both cleanliness and comfort." },
      { type: "heading", level: 3, text: "Mattress" },
      { type: "template", text: "The Brand is Dutchcraft and the model is Townsend Pillowtop. We get them from Knoxville Wholesale Furniture." },
    ],
  },
  {
    slug: "snow-roads-christmas",
    title: "Snow / Roads / Christmas",
    category: "Guest Communication",
    sortOrder: 18,
    content: [
      { type: "heading", level: 3, text: "Mountain Roads" },
      { type: "template", text: "The roads are typical mountain roads. There are sections that are steep and curvy with some switch backs to get up the mountain. Some areas have guardrails, and some do not. The roads are also not lit at night. With this said, the roads are 2 lanes and paved all the way up. If you take your time and stay in your lane you won't have any issues." },
      { type: "heading", level: 3, text: "Snow & Ice Conditions" },
      { type: "template", text: "As with all mountain roads in the area, if snow or ice conditions are present 4-wheel drive and/or snow chains are required. With this said, we only get 5-8 snow days a year and the worst part of winter is usually January to March.\n\nThese are county roads, and they would only be treated after a storm hits. With this said, in the 10 years we have been doing this, it has only been needed a handful of times. Typically, the weather warms up after a storm and treatment is not needed." },
      { type: "heading", level: 3, text: "Christmas Decorations" },
      { type: "template", text: "We decorate our cabins with a Christmas tree, stockings, and a wreath on the front door. We typically try to have all of our cabins decorated prior to Thanksgiving. Decorations are typically taken down mid to late January." },
    ],
  },
  {
    slug: "pool-clubhouse",
    title: "Pool / Clubhouse Access",
    category: "Guest Communication",
    sortOrder: 19,
    content: [
      { type: "template", label: "No Pool Access", text: "This cabin does not have access to community swimming pools. If you were looking for water activities and are planning on staying during summer months there are many outdoor activities to choose from. Most water activities are open starting Memorial Day weekend through labor day weekend. Try white water rafting, tubing, Dollywood Splash Country, Soaky Mountain water park, or Wild Bear Falls Water Park." },
      { type: "template", label: "Pool Pass Info", text: "To access the pool and clubhouse areas, please use the pool pass hanging on the hooks in the cabin. Only one pass is needed per group." },
      { type: "heading", level: 3, text: "In-Season (Memorial Day to Labor Day)" },
      { type: "paragraph", text: "The community pools and clubhouses are open daily from 9 AM to 9 PM, weather permitting. If the pools are closed, the other amenities at that clubhouse will also be unavailable." },
      { type: "heading", level: 4, text: "North Clubhouse (Closed Wednesdays)" },
      { type: "paragraph", text: "705 Village Loop Rd. — 3 pools, lighted tennis courts, paved walking trail, ping pong, foosball, and assorted yard games." },
      { type: "heading", level: 4, text: "South Baden Clubhouse (Closed Tuesdays)" },
      { type: "paragraph", text: "1319 South Baden Drive — Swimming pool, tennis courts, horseshoes, kids' playground, and home-style workout room." },
      { type: "heading", level: 4, text: "Upper Alpine Clubhouse (Closed Tues & Wed)" },
      { type: "paragraph", text: "1151 Upper Alpine Road — Pool and kids' pool with water feature." },
      { type: "heading", level: 3, text: "Off-Season" },
      { type: "paragraph", text: "During the off-season, when the pools are closed, the community gym at the South Baden Clubhouse remains open, but only during office hours. These hours vary, so it's recommended to call ahead at (865) 436-4440 to confirm availability.\n\nFor the most current hours of operation and any closures, please visit https://www.chaletvillageownersclub.com." },
    ],
  },
  {
    slug: "website-newsletter",
    title: "Website / Newsletter",
    category: "Guest Communication",
    sortOrder: 20,
    content: [
      { type: "template", text: "Search Heaven's Cabins online to find our website. You can go to our website and sign up for our newsletter. We send out emails when new cabins go live. Scroll toward the bottom where you can input your name and email to sign up for the emails." },
    ],
  },
  {
    slug: "bug-responses",
    title: "Bug Responses",
    category: "Guest Communication",
    sortOrder: 21,
    content: [
      { type: "heading", level: 3, text: "Stink Bugs" },
      { type: "template", text: "These are \"stink bugs\". Stink bugs are about 1/2 an inch long and appear to have a small shield-shaped object on their backs. They don't bite or carry disease. They have no natural predators, and they are immune to most pesticides. Fortunately they are harmless. The best way to deal with them is to catch and kill or flush them down the toilet. Don't just put them back outside as they will make their way back in. They are seeking warmth. They are typically worst in fall once cooler weather rolls in.\n\nUnfortunately, stink bugs have been especially bad this year, and the warmer than usual weather we just had has only made the situation worse. Many, if not all, cabins in the area are experiencing similar issues right now. I can also share that I am dealing with them at my personal home as well, and we're in the suburbs (not in the mountains or forest) so this is a widespread seasonal problem rather than something isolated to the cabin.\n\nOur pest control company services our cabins on a monthly basis. They were most recently at this cabin on December 15th. While stink bugs are unfortunately very difficult to fully prevent or eliminate during peak season, we do everything we can to stay on top of treatment and minimize their presence.\n\nI'm very sorry again for the discomfort this has caused during your stay. If there's anything additional we can do let us know." },
    ],
  },
  {
    slug: "things-to-do",
    title: "Things to Do / Food",
    category: "Local Info & Troubleshooting",
    sortOrder: 22,
    content: [
      { type: "heading", level: 3, text: "Food Recommendations" },
      { type: "template", text: "Gatlinburg has a lot of great places to eat! For breakfast, we like Pancake Pantry (heads up, its cash only), Davy Crockets breakfast camp (split a cinnamon roll as a breakfast appetizer!) or for a quick grab and go, the Donut Friar has great donuts! Two doors down from Donut Friar is our favorite local coffee spot, Coffee & Company. Also, for breakfast downtown, you can park on the main street until 9am!\n\nFor lunch/dinner we love Smoky Mountain Brewery, if anyone in your group likes beer, get the beer sampler to try all the beer they have! They have great burgers, pizza and sandwiches! Other great dinner spots are Cherokee Grill, try the prosperity steak; the Park Grill, Calhouns, Best Italian, and so many more. You can pretty much park and walk down the strip and look at menus as you go.\n\nP.S. one of the cheapest all day parking is at Ole Smoky Moonshine/Mellow Mushroom parking lot, it is $5. Parking along River Rd is free, but the spots go quick!" },
      { type: "heading", level: 3, text: "Activities — Spring / Fall" },
      { type: "template", text: "There are so many activities to do in and around the Gatlinburg area. The biggest is the Smoky Mountain National Park, search the web for hiking in the smokys for a great website to sort all the trails by difficulty, distance and time. Walking around downtown you will find tons of things to do from putt putt, arcades, Ripleys museums, moonshine tasting, sky lift and more! We love the aquarium, there are lots of interactive areas for kids or kids at heart, plus they have penguins! Our favorite zip lining is Climb Works Canopy. There are mountain coasters, horseback riding and atvs. We also recommend checking out The Island in Pigeon Forge, they have a big ferris wheel, musical water fountain show, obstacle course, arcade, restaurants and shops! Pigeon Forge is also home to Dollywood Theme Park and several dinner shows. Our favorite dinner show is Hatfields & McCoys! There is too much to do to describe everything, so if you have a question regarding a specific activity please let me know!" },
      { type: "heading", level: 3, text: "Activities — Summer" },
      { type: "template", text: "There are so many activities to do in and around the Gatlinburg area. The biggest is the Smoky Mountain National Park, search the web for hiking in the smokys for a great website to sort all the trails by difficulty, distance and time. Walking around downtown you will find tons of things to do from putt putt, arcades, Ripleys museums, moonshine tasting, sky lift and more! We love the aquarium, there are lots of interactive areas for kids or kids at heart, plus they have penguins! Our favorite zip lining is Climb Works Canopy. There is white water rafting, tubing in Townsend, mountain coasters, horseback riding and atvs. We also recommend checking out The Island in Pigeon Forge, they have a big ferris wheel, musical water fountain show, obstacle course, arcade, restaurants and shops! Pigeon Forge is also home to Dollywood Theme Park, Splash Country water park and several dinner shows. Our favorite dinner show is Hatfields & McCoys! There is too much to do to describe everything, so if you have a question regarding a specific activity please let me know!" },
      { type: "heading", level: 3, text: "Activities — Winter" },
      { type: "template", text: "There are so many activities to do in and around the Gatlinburg area. The biggest is the Smoky Mountain National Park, search the web for hiking in the smokys for a great website to sort all the trails by difficulty, distance and time. Walking around downtown you will find tons of things to do from putt putt, arcades, Ripleys museums, moonshine tasting, sky lift and more! We love the aquarium, there are lots of interactive areas for kids or kids at heart, plus they have penguins! Our favorite zip lining is Climb Works Canopy, yes you can zip line in winter. For fun winter activities visit Ober Gatlinburg, guaranteed snow for tubing from thanksgiving to early March. They have skiing (pending weather conditions), snow tubing, ice skating and more. You can ride the gondola up the mountain from downtown or drive straight there. We also recommend checking out The Island in Pigeon Forge, they have a big ferris wheel, musical water fountain show, obstacle course, arcade, restaurants and shops! There is too much to do to describe everything, so if you have a question regarding a specific activity please let me know!" },
    ],
  },
  {
    slug: "troubleshooting",
    title: "Troubleshooting",
    category: "Local Info & Troubleshooting",
    sortOrder: 23,
    content: [
      { type: "heading", level: 3, text: "Fireplace Pilot Light" },
      { type: "template", text: "Here is a video that shows how to relight the pilot light. Complete these steps with the wall timer in the off position. Once the pilot light is lit. Turn the wall timer.\nFYI: not all fireplaces are the exact same, but they are all very similar.\nLet me know if you have any issues.\nhttps://www.youtube.com/watch?v=CvL_fAFRIW8" },
      { type: "heading", level: 3, text: "Cable / TV" },
      { type: "template", text: "If any TV in the cabin is receiving a signal or if internet/Wi-Fi is working, so should all the other TVs (unless a cable box went bad, which is very rare). So the first step would be to check if any other TV is working. If all services are out please let us know as there may be an outage in the area for us to report. If the problem is with one TV please follow the troubleshooting steps below." },
      { type: "steps", items: [
        "Typically the main culprit is the cable box not actually being on. Even when off, the lights are lit up on the box. Try hitting the master power button on the cable box (the lights should get brighter once turned on).",
        "If there was a cable outage sometimes the cable box needs to be reset. Try simply unplugging the cable box, wait 60 seconds, then plug back in. Or, press the reset button on the bottom right of the cable box. The symbol looks like a circle with an arrow. Then use the arrow buttons to select \"reboot\".",
        "Make sure the HDMI cables are properly plugged in the back of the TV and the cable box and make sure the TV is on the correct input. Prior guests may have messed with the cables if they used their own devices.",
        "If the remote is non-responsive, the batteries may be dead. Try swapping the batteries with a different remote. There should be extra batteries in the \"power outage\" bin under the kitchen sink.",
        "If you are still experiencing issues after the troubleshooting, please let us know.",
      ]},
      { type: "heading", level: 3, text: "Fire Pit" },
      { type: "template", text: "Below is a link to \"How To\" videos we made and also written out instructions.\nwww.heavenscabins.com/troubleshooting\n\nFirst make sure you are following the directions on the sign on how to start the firepit. Make sure you turn the safety timer and make sure the main gas line (under the firepit) is turned on. It should be parallel with the gas line (Note: this should never be turned off. If it is off please leave in on position).\n\nIf you smell gas the firepit should light.\n\nThere is a little metal grate, under which, houses the igniter and the thermocouple. Make sure there isn't any fire glass on top of that metal grate and also inside it (you may need to bend back the metal piece to remove the fire glass). Then try restarting it. You can also clean off the thermocouple — the little metal nodule right next to the igniter. Sometimes if guests are burning things in the fire-pit this will get covered in soot causing the pit to turn off or not turn on.\n\nIf the ignitor is not sparking, the battery might have died. Just unscrew the ignitor push button to replace the battery. There is also a small chance the ignitor went bad. In this case you can manually light the firepit using a lighter or match (while still following the instructions on the sign)." },
      { type: "heading", level: 3, text: "Keurig" },
      { type: "template", label: "Basic Reset", text: "A basic reset resolves many common issues experienced with Keurig brewers. To perform a basic reset:\n1) Turn the machine off, if possible, and unplug it for several minutes.\n2) Plug the machine back in and try a brew cycle again.\n\nIf simply unplugging your brewer doesn't work:\n1) Remove the water reservoir before powering the machine off and unplugging. Allow the brewer to sit unplugged for a few minutes without the water reservoir attached.\n2) Plug your Keurig into its own designated outlet.\n3) Power the machine back on and then replace the reservoir.\n\nLet me know if you still have issues.\nThank you,\nMatt" },
    ],
  },
  {
    slug: "hot-tub",
    title: "Hot Tub Troubleshooting",
    category: "Local Info & Troubleshooting",
    sortOrder: 24,
    content: [
      { type: "heading", level: 3, text: "Jets Not Working" },
      { type: "template", text: "If any of the jets are working, then all of the jets should work as they run off the same pump. Jets can be turned off/on in sections by the control values on the top of the hot tub. Jets can also be turned on/off individually at the actual jet underwater. You would just have to turn the outside body of the jet." },
      { type: "heading", level: 3, text: "Hot Tub Overheating" },
      { type: "template", text: "It sounds like the hot tub is on the wrong filtration cycle causing it to run too often which then causes the overheating. The filtration cycle should be on F1 or F2. If I had to guess it is currently on F7 or F8 which is too high. Follow the directions below to change the filter cycle back to F1 or F2 from the hot tub buttons.\n\nChecking the filtration cycle can be done by pushing the warm button once then pushing the main jet button once, this will allow you to preview what cycle you are on.\n\nIf you are on F7 or F8 then push the warm button to scroll through the cycles until you get to F1 or F2.\n\nTo expedite the hot tub cooling, you can leave the hot tub cover off." },
      { type: "heading", level: 3, text: "Hot Tub Not Heating" },
      { type: "template", text: "The hot tub was probably accidentally put in Economy or Sleep mode. It needs to be in Standard mode (ST). See below to get it back to Standard.\n\nNote: not all controls panels are the same but many operate very similarly.\nOn most controls you can touch the \"warm\" button (arrow up) then the \"light\" or \"mode\" button, to select your 3 different modes:" },
      { type: "bullets", items: [
        "ST = Standard mode – The spa will filter as set and heat as needed",
        "EC = Economy mode – The spa will filter as set and only heat during the filtration modes",
        "SL = Sleep mode – Will maintain 20 degrees below set temperature during the filtration modes",
      ]},
      { type: "paragraph", text: "Let me know if you still have issues after doing that troubleshooting above." },
    ],
  },
  {
    slug: "kitchen-food",
    title: "Kitchen / Food & Groceries",
    category: "Local Info & Troubleshooting",
    sortOrder: 25,
    content: [
      { type: "heading", level: 3, text: "Refrigerator" },
      { type: "template", text: "Upon your arrival, the refrigerator will be empty. When you add a lot of warm foods and drinks to an empty fridge, it will take a while for the fridge to cool everything down to the right temperature. This is because the fridge has to work harder to lower the temperature of the new items and bring the overall temperature back to its set level.\n\nThis process can take several hours, and in the meantime, the items inside might not be kept as cold as they should be.\n\nTo keep your food and drinks fresh, try to avoid adding too many warm items at once. If you have a lot of items that need to go in, consider using a cooler with ice to cool the items down before placing them in the fridge. This will help the fridge maintain a more consistent and safe temperature.\n\nYou can determine if the refrigerator is cooling by checking the freezer. If the freezer is working, the refrigerator is cooling." },
      { type: "heading", level: 3, text: "Kitchen Stock" },
      { type: "template", text: "The kitchen is stocked with everything you would expect in a normal kitchen plus a Keurig and Regular Coffee Pot (we provide filters, you just need to provide coffee or standard K cups). Other items include Pots and Pans, Griddle, Blender, Toaster, Waffle Iron, 6 Quart Slow Cooker, Cake Pans, Baking Dishes and Basic Spices (we do not provide cooking oils). Please note we do not provide tin foil, saran wrap, baggies, etc. you will need to bring supplies for leftovers if you will need it. We do provide a set of glass storage dishes but these are often removed from the cabin, please plan ahead if you will be wanting to take food home. If you have a question about a specific kitchen item please ask.\n\nThe grill is propane and we do provide the propane. Cleaning the grill is the responsibility of the guest. PLEASE NOTE: Most grills are connected to the cabins main gas line, you will not see a propane tank under the grill.\n\nThe nearest grocery store is Food City in Gatlinburg. Also close by is Publix, Kroger, and another Food City all located in Pigeon Forge." },
      { type: "heading", level: 3, text: "Food Delivery" },
      { type: "template", text: "Instacart delivers to the mountain if you are looking to have your groceries delivered. (No deliveries can take place before your check-in time at 4 pm). There is also a local grocery delivery company called Smoky Mountain Grocery (smokymountaingrocery.com). Give them your list and they will do your shopping, deliver it and put it away in the kitchen for you. This is great if you are arriving late but want to have groceries ready for you to make breakfast in the morning. They will reach out to me to coordinate the delivery." },
      { type: "heading", level: 3, text: "Catering" },
      { type: "template", text: "We have had a lot of guests use Fruitful Vintage Personal Chef (865-774-0251) – www.fruitfulvintagechef.com. We have heard nothing but good things." },
    ],
  },
  {
    slug: "local-services",
    title: "Local Services & Contacts",
    category: "Local Info & Troubleshooting",
    sortOrder: 26,
    content: [
      { type: "heading", level: 3, text: "Mobility Rentals" },
      { type: "paragraph", text: "https://www.mobilitymatterstn.com/contact-us.html\n865-304-8989 | Info@mobilitymatterstn.com\nAddress: 2121 East Broadway Ave, Maryville, TN 37804" },
      { type: "heading", level: 3, text: "Shipping Services" },
      { type: "template", text: "USPS will not deliver to the mountain. FedEx and UPS will.\n\nIf you shipped something to the cabin it would have to arrive during your stay, and you would have to accept delivery. Items cannot be delivered beforehand, and we cannot be responsible for any packages shipped to the cabin. We also do not have a physical office to send packages to.\n\nAn option would be to ship the items to the UPS Store in Gatlinburg. They can accept the package and hold it for you until you come pick it up. You would address the package to your name but use the UPS Store address (see below).\n\n\"Your Name\"\n813 East Parkway\nGatlinburg, TN 37738\n\nThere is a cost for this. UPS will charge $5 to $10 for holding it. The cost is dependent on the size of the package. Feel free to call them directly if you have any questions about this service: (865) 277-7077." },
      { type: "heading", level: 3, text: "Car Services" },
      { type: "template", text: "I do not have any specific recommendations on shuttles/car services. I know due to the distance and the fact you need a car while you are here to get around, that renting a car is typically the most cost-effective route. If not, I know Uber/Lyft is available. I also found these websites when doing a quick search.\n\nhttps://www.smokymountainsanytime.com/transportation/\nhttps://airportparkingreservations.com/shuttles/knoxville_airport_tys/l_gatlinburg\nhttps://www.cruzecab.com/\n\nHope this helps." },
      { type: "heading", level: 3, text: "Dumpster" },
      { type: "paragraph", text: "714 Heiden Dr. Gatlinburg, TN 37738 (open daily from 8:30 am to 4:00 pm)" },
      { type: "heading", level: 3, text: "Photography" },
      { type: "paragraph", text: "Ashley Leffew Photography - https://ashleyleffewphotography.com/" },
    ],
  },
];

export async function seedCommTemplates() {
  for (const section of sections) {
    await db.insert(commTemplates).values({
      slug: section.slug,
      title: section.title,
      category: section.category,
      content: JSON.stringify(section.content),
      sortOrder: section.sortOrder,
    });
  }
  console.log(`Seeded ${sections.length} communication template sections`);
}
