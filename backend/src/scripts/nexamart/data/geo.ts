/**
 * Twenty Indian states with real city names and PIN code prefixes. Street addresses built from these are fictional.
 * `code` is the ISO 3166-2:IN subdivision without "IN-" (also the key of GST_STATE_CODES).
 */
export type StateData = { code: string; name: string; cities: Array<{ name: string; pin: string }> }

export const STATES: StateData[] = [
  { code: "MH", name: "Maharashtra", cities: [{ name: "Mumbai", pin: "4000" }, { name: "Pune", pin: "4110" }, { name: "Nagpur", pin: "4400" }, { name: "Nashik", pin: "4220" }] },
  { code: "KA", name: "Karnataka", cities: [{ name: "Bengaluru", pin: "5600" }, { name: "Mysuru", pin: "5700" }, { name: "Mangaluru", pin: "5750" }, { name: "Hubballi", pin: "5800" }] },
  { code: "TN", name: "Tamil Nadu", cities: [{ name: "Chennai", pin: "6000" }, { name: "Coimbatore", pin: "6410" }, { name: "Madurai", pin: "6250" }] },
  { code: "DL", name: "Delhi", cities: [{ name: "New Delhi", pin: "1100" }, { name: "Dwarka", pin: "1100" }] },
  { code: "UP", name: "Uttar Pradesh", cities: [{ name: "Lucknow", pin: "2260" }, { name: "Noida", pin: "2013" }, { name: "Varanasi", pin: "2210" }, { name: "Kanpur", pin: "2080" }] },
  { code: "GJ", name: "Gujarat", cities: [{ name: "Ahmedabad", pin: "3800" }, { name: "Surat", pin: "3950" }, { name: "Vadodara", pin: "3900" }, { name: "Rajkot", pin: "3600" }] },
  { code: "RJ", name: "Rajasthan", cities: [{ name: "Jaipur", pin: "3020" }, { name: "Jodhpur", pin: "3420" }, { name: "Udaipur", pin: "3130" }] },
  { code: "WB", name: "West Bengal", cities: [{ name: "Kolkata", pin: "7000" }, { name: "Howrah", pin: "7111" }, { name: "Siliguri", pin: "7340" }] },
  { code: "TG", name: "Telangana", cities: [{ name: "Hyderabad", pin: "5000" }, { name: "Warangal", pin: "5060" }] },
  { code: "KL", name: "Kerala", cities: [{ name: "Kochi", pin: "6820" }, { name: "Thiruvananthapuram", pin: "6950" }, { name: "Kozhikode", pin: "6730" }] },
  { code: "AP", name: "Andhra Pradesh", cities: [{ name: "Visakhapatnam", pin: "5300" }, { name: "Vijayawada", pin: "5200" }] },
  { code: "PB", name: "Punjab", cities: [{ name: "Ludhiana", pin: "1410" }, { name: "Amritsar", pin: "1430" }, { name: "Jalandhar", pin: "1440" }] },
  { code: "HR", name: "Haryana", cities: [{ name: "Gurugram", pin: "1220" }, { name: "Faridabad", pin: "1210" }, { name: "Panipat", pin: "1321" }] },
  { code: "MP", name: "Madhya Pradesh", cities: [{ name: "Indore", pin: "4520" }, { name: "Bhopal", pin: "4620" }, { name: "Gwalior", pin: "4740" }] },
  { code: "BR", name: "Bihar", cities: [{ name: "Patna", pin: "8000" }, { name: "Gaya", pin: "8230" }] },
  { code: "OR", name: "Odisha", cities: [{ name: "Bhubaneswar", pin: "7510" }, { name: "Cuttack", pin: "7530" }] },
  { code: "AS", name: "Assam", cities: [{ name: "Guwahati", pin: "7810" }, { name: "Dibrugarh", pin: "7860" }] },
  { code: "JH", name: "Jharkhand", cities: [{ name: "Ranchi", pin: "8340" }, { name: "Jamshedpur", pin: "8310" }] },
  { code: "CT", name: "Chhattisgarh", cities: [{ name: "Raipur", pin: "4920" }, { name: "Bilaspur", pin: "4950" }] },
  { code: "GA", name: "Goa", cities: [{ name: "Panaji", pin: "4030" }, { name: "Margao", pin: "4036" }] },
]

export const STREETS = [
  "MG Road", "Station Road", "Gandhi Nagar", "Nehru Street", "Main Bazaar", "Lake View Road", "Temple Street",
  "Church Road", "Market Road", "Ring Road", "Park Avenue", "Civil Lines", "Sector 21", "Shivaji Nagar", "Rajaji Street",
  "Anna Salai", "Brigade Road", "Linking Road", "Ashram Road", "College Road",
]

export const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Arjun", "Sai", "Reyansh", "Krishna", "Ishaan", "Rohan", "Karthik", "Rahul", "Vikram",
  "Siddharth", "Harsh", "Manish", "Suresh", "Ramesh", "Anil", "Deepak", "Imran", "Farhan", "Gurpreet", "Harpreet",
  "Joseph", "Thomas", "Abhishek", "Nikhil", "Pranav", "Varun", "Yash",
  "Aanya", "Diya", "Ananya", "Saanvi", "Ishita", "Priya", "Kavya", "Meera", "Lakshmi", "Pooja", "Neha", "Sneha",
  "Divya", "Asha", "Sunita", "Rekha", "Fatima", "Ayesha", "Simran", "Jaspreet", "Mary", "Anjali", "Riya", "Shreya",
  "Nandini", "Swati", "Pallavi", "Tanvi", "Bhavna", "Revathi",
]

export const LAST_NAMES = [
  "Sharma", "Verma", "Gupta", "Iyer", "Iyengar", "Nair", "Menon", "Reddy", "Rao", "Naidu", "Patel", "Shah", "Mehta",
  "Desai", "Joshi", "Kulkarni", "Deshpande", "Patil", "Chatterjee", "Banerjee", "Mukherjee", "Das", "Bose", "Singh",
  "Kaur", "Gill", "Khan", "Qureshi", "Ansari", "Fernandes", "D'Souza", "Pillai", "Krishnan", "Subramanian", "Agarwal",
  "Jain", "Bansal", "Malhotra", "Kapoor", "Chopra", "Mishra", "Tiwari", "Pandey", "Yadav", "Chauhan", "Rathore",
  "Bhat", "Hegde", "Shetty", "Gowda",
]

export const BUSINESS_SUFFIXES = ["Traders", "Enterprises", "Industries", "Agencies", "Distributors", "Retail", "& Sons", "Supplies"]
