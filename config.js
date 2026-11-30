// Shared product configuration: questions, intents, plans, limits.
export const QUESTIONS = [
  { id: 'weekend', text: 'Your ideal Saturday?', options: [
    ['explore', 'Out exploring somewhere new'], ['home', 'At home: cooking, series, recharge'],
    ['family', 'Family and old friends'], ['build', 'Learning or building something']] },
  { id: 'money', text: 'Money in a relationship, ideally?', options: [
    ['shared', 'Fully shared'], ['hybrid', 'Shared goals, personal freedom'],
    ['separate', 'Mostly separate'], ['flex', 'Figure it out together']] },
  { id: 'move', text: 'A great job offer comes from another city. You...', options: [
    ['go', 'Take it. Careers matter'], ['together', 'Decide together, always'],
    ['stay', 'Stay near family'], ['depends', 'Depends on the offer']] },
  { id: 'family', text: "Family's role in big decisions?", options: [
    ['high', "Central. Their opinion matters a lot"], ['inform', 'Kept informed, I decide'],
    ['indep', 'Mostly independent']] },
  { id: 'conflict', text: 'After an argument you...', options: [
    ['talk', 'Talk it out right away'], ['cool', 'Need time to cool off'],
    ['write', 'Write it down first'], ['humor', 'Break the tension with humour']] },
  { id: 'future', text: 'In five years, home is...', options: [
    ['samecity', 'A settled place in a city I like'], ['abroad', 'Possibly abroad'],
    ['hometown', 'Back near my hometown'], ['unsure', 'Not sure. Open to it']] },
];
export const INTENTS = [
  ['marriage', 'Marriage in the next 1-2 years'],
  ['serious', 'A serious relationship'],
  ['open', 'Open to seeing where it goes'],
];
// Who may be shown to whom. Intent is a HARD filter, not a preference slider.
export const INTENT_COMPAT = {
  marriage: ['marriage', 'serious'],
  serious: ['marriage', 'serious', 'open'],
  open: ['serious', 'open'],
};
export const CITIES = ['Bengaluru', 'Hyderabad', 'Pune', 'Chennai', 'Mumbai', 'Gurugram', 'Noida', 'Delhi', 'Kolkata', 'Ahmedabad', 'Kochi', 'Indore', 'Jaipur', 'Other'];
export const PLANS = {
  plus_1m: { label: 'Tandem Plus, 1 month', inr: 299, days: 30 },
  plus_3m: { label: 'Tandem Plus, 3 months', inr: 699, days: 90 },
};
export const LIMITS = {
  free: { intros: 3, notes: 2 },
  plus: { intros: 8, notes: 1000 },
  matchHours: 72,        // a match expires if nobody writes within this window
  linkGuardMessages: 10, // no phone numbers/links in the first N messages of a match
};
