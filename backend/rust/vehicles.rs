// Generated from ../../vehicles.json — vehicle database.
pub struct Vehicle {
    pub id: &'static str, pub name: &'static str, pub dept: &'static str,
    pub category: &'static str, pub body: &'static str,
    pub primary: [f64; 3], pub secondary: [f64; 3], pub stripe: [f64; 3],
    pub label: &'static str, pub speed: u32, pub handling: u32,
    pub durability: u32, pub cost: u32, pub rank: &'static str,
}
pub const VEHICLES: &[Vehicle] = &[
    Vehicle { id:"sheriff-caprice", name:"Sheriff Caprice", dept:"sheriff", category:"sedan", body:"sedan", primary:[0.05, 0.42, 0.22], secondary:[0.96, 0.97, 0.96], stripe:[0.85, 0.68, 0.15], label:"SHERIFF", speed:92, handling:84, durability:70, cost:0, rank:"Cadet" },
    Vehicle { id:"sheriff-explorer", name:"Sheriff Explorer", dept:"sheriff", category:"suv", body:"suv", primary:[0.05, 0.42, 0.22], secondary:[0.96, 0.97, 0.96], stripe:[0.85, 0.68, 0.15], label:"SHERIFF", speed:86, handling:78, durability:88, cost:1200, rank:"Officer" },
    Vehicle { id:"sheriff-tahoe", name:"Sheriff Tahoe", dept:"sheriff", category:"suv", body:"suv", primary:[0.04, 0.35, 0.19], secondary:[0.96, 0.97, 0.96], stripe:[0.85, 0.68, 0.15], label:"SHERIFF K9", speed:82, handling:72, durability:95, cost:2400, rank:"Senior Officer" },
    Vehicle { id:"sheriff-f150", name:"Sheriff F-150", dept:"sheriff", category:"truck", body:"truck", primary:[0.05, 0.42, 0.22], secondary:[0.96, 0.97, 0.96], stripe:[0.85, 0.68, 0.15], label:"SHERIFF", speed:84, handling:70, durability:92, cost:2000, rank:"Officer" },
    Vehicle { id:"police-caprice", name:"Police Caprice", dept:"police", category:"sedan", body:"sedan", primary:[0.04, 0.04, 0.06], secondary:[0.96, 0.97, 0.98], stripe:[0.05, 0.3, 0.9], label:"POLICE", speed:94, handling:86, durability:70, cost:0, rank:"Cadet" },
    Vehicle { id:"police-explorer", name:"Police Explorer", dept:"police", category:"suv", body:"suv", primary:[0.04, 0.04, 0.06], secondary:[0.96, 0.97, 0.98], stripe:[0.05, 0.3, 0.9], label:"POLICE", speed:88, handling:80, durability:88, cost:1200, rank:"Officer" },
    Vehicle { id:"police-charger", name:"Police Charger", dept:"police", category:"sedan", body:"sedan", primary:[0.04, 0.04, 0.06], secondary:[0.96, 0.97, 0.98], stripe:[0.05, 0.3, 0.9], label:"POLICE INTERCEPTOR", speed:98, handling:82, durability:74, cost:3000, rank:"Corporal" },
    Vehicle { id:"police-tahoe", name:"Police Tahoe", dept:"police", category:"suv", body:"suv", primary:[0.04, 0.04, 0.06], secondary:[0.96, 0.97, 0.98], stripe:[0.05, 0.3, 0.9], label:"POLICE K9", speed:84, handling:74, durability:96, cost:2400, rank:"Senior Officer" },
    Vehicle { id:"pool-unmarked", name:"Unmarked Sedan", dept:"motorpool", category:"sedan", body:"sedan", primary:[0.32, 0.34, 0.38], secondary:[0.32, 0.34, 0.38], stripe:[0.32, 0.34, 0.38], label:"", speed:90, handling:84, durability:68, cost:1500, rank:"Officer" },
    Vehicle { id:"pool-traffic", name:"Traffic Explorer", dept:"motorpool", category:"suv", body:"suv", primary:[0.95, 0.75, 0.1], secondary:[0.08, 0.08, 0.1], stripe:[0.9, 0.45, 0.05], label:"TRAFFIC", speed:87, handling:79, durability:86, cost:1800, rank:"Officer" },
    Vehicle { id:"pool-swat", name:"SWAT Van", dept:"motorpool", category:"van", body:"van", primary:[0.1, 0.12, 0.14], secondary:[0.1, 0.12, 0.14], stripe:[0.7, 0.1, 0.1], label:"SWAT", speed:72, handling:62, durability:100, cost:5000, rank:"Sergeant" },
    Vehicle { id:"pool-rescue", name:"Rescue Truck", dept:"motorpool", category:"truck", body:"truck", primary:[0.85, 0.18, 0.12], secondary:[0.96, 0.96, 0.96], stripe:[0.95, 0.8, 0.1], label:"RESCUE", speed:78, handling:68, durability:94, cost:3500, rank:"Corporal" },
];
pub const CATEGORIES: &[(&str, &str)] = &[("sedan","Patrol Sedan"),("suv","Patrol SUV"),("truck","Patrol Truck"),("van","Specialty Van")];
pub const DEPARTMENTS: &[(&str, &str, &str)] = &[("sheriff","Sheriff","green / white"),("police","Police","black / white"),("motorpool","Motor Pool","shared fleet")];
