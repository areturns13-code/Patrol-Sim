package main
// Generated from ../../vehicles.json — vehicle database (Sheriff green/white, Police black/white).
type Vehicle struct {
	ID string `json:"id"`; Name string `json:"name"`; Dept string `json:"dept"`
	Category string `json:"category"`; Body string `json:"body"`
	Primary []float64 `json:"primary"`; Secondary []float64 `json:"secondary"`
	Stripe []float64 `json:"stripe"`; Label string `json:"label"`
	Speed int `json:"speed"`; Handling int `json:"handling"`
	Durability int `json:"durability"`; Cost int `json:"cost"`; Rank string `json:"rank"`
}
var Vehicles = []Vehicle{
	{ID:"sheriff-caprice",Name:"Sheriff Caprice",Dept:"sheriff",Category:"sedan",Body:"sedan",Primary:[]float64{0.05,0.42,0.22},Secondary:[]float64{0.96,0.97,0.96},Stripe:[]float64{0.85,0.68,0.15},Label:"SHERIFF",Speed:92,Handling:84,Durability:70,Cost:0,Rank:"Cadet"},
	{ID:"sheriff-explorer",Name:"Sheriff Explorer",Dept:"sheriff",Category:"suv",Body:"suv",Primary:[]float64{0.05,0.42,0.22},Secondary:[]float64{0.96,0.97,0.96},Stripe:[]float64{0.85,0.68,0.15},Label:"SHERIFF",Speed:86,Handling:78,Durability:88,Cost:1200,Rank:"Officer"},
	{ID:"sheriff-tahoe",Name:"Sheriff Tahoe",Dept:"sheriff",Category:"suv",Body:"suv",Primary:[]float64{0.04,0.35,0.19},Secondary:[]float64{0.96,0.97,0.96},Stripe:[]float64{0.85,0.68,0.15},Label:"SHERIFF K9",Speed:82,Handling:72,Durability:95,Cost:2400,Rank:"Senior Officer"},
	{ID:"sheriff-f150",Name:"Sheriff F-150",Dept:"sheriff",Category:"truck",Body:"truck",Primary:[]float64{0.05,0.42,0.22},Secondary:[]float64{0.96,0.97,0.96},Stripe:[]float64{0.85,0.68,0.15},Label:"SHERIFF",Speed:84,Handling:70,Durability:92,Cost:2000,Rank:"Officer"},
	{ID:"police-caprice",Name:"Police Caprice",Dept:"police",Category:"sedan",Body:"sedan",Primary:[]float64{0.04,0.04,0.06},Secondary:[]float64{0.96,0.97,0.98},Stripe:[]float64{0.05,0.3,0.9},Label:"POLICE",Speed:94,Handling:86,Durability:70,Cost:0,Rank:"Cadet"},
	{ID:"police-explorer",Name:"Police Explorer",Dept:"police",Category:"suv",Body:"suv",Primary:[]float64{0.04,0.04,0.06},Secondary:[]float64{0.96,0.97,0.98},Stripe:[]float64{0.05,0.3,0.9},Label:"POLICE",Speed:88,Handling:80,Durability:88,Cost:1200,Rank:"Officer"},
	{ID:"police-charger",Name:"Police Charger",Dept:"police",Category:"sedan",Body:"sedan",Primary:[]float64{0.04,0.04,0.06},Secondary:[]float64{0.96,0.97,0.98},Stripe:[]float64{0.05,0.3,0.9},Label:"POLICE INTERCEPTOR",Speed:98,Handling:82,Durability:74,Cost:3000,Rank:"Corporal"},
	{ID:"police-tahoe",Name:"Police Tahoe",Dept:"police",Category:"suv",Body:"suv",Primary:[]float64{0.04,0.04,0.06},Secondary:[]float64{0.96,0.97,0.98},Stripe:[]float64{0.05,0.3,0.9},Label:"POLICE K9",Speed:84,Handling:74,Durability:96,Cost:2400,Rank:"Senior Officer"},
	{ID:"pool-unmarked",Name:"Unmarked Sedan",Dept:"motorpool",Category:"sedan",Body:"sedan",Primary:[]float64{0.32,0.34,0.38},Secondary:[]float64{0.32,0.34,0.38},Stripe:[]float64{0.32,0.34,0.38},Label:"",Speed:90,Handling:84,Durability:68,Cost:1500,Rank:"Officer"},
	{ID:"pool-traffic",Name:"Traffic Explorer",Dept:"motorpool",Category:"suv",Body:"suv",Primary:[]float64{0.95,0.75,0.1},Secondary:[]float64{0.08,0.08,0.1},Stripe:[]float64{0.9,0.45,0.05},Label:"TRAFFIC",Speed:87,Handling:79,Durability:86,Cost:1800,Rank:"Officer"},
	{ID:"pool-swat",Name:"SWAT Van",Dept:"motorpool",Category:"van",Body:"van",Primary:[]float64{0.1,0.12,0.14},Secondary:[]float64{0.1,0.12,0.14},Stripe:[]float64{0.7,0.1,0.1},Label:"SWAT",Speed:72,Handling:62,Durability:100,Cost:5000,Rank:"Sergeant"},
	{ID:"pool-rescue",Name:"Rescue Truck",Dept:"motorpool",Category:"truck",Body:"truck",Primary:[]float64{0.85,0.18,0.12},Secondary:[]float64{0.96,0.96,0.96},Stripe:[]float64{0.95,0.8,0.1},Label:"RESCUE",Speed:78,Handling:68,Durability:94,Cost:3500,Rank:"Corporal"},
}
var Categories = []map[string]string{{"id":"sedan","name":"Patrol Sedan"},{"id":"suv","name":"Patrol SUV"},{"id":"truck","name":"Patrol Truck"},{"id":"van","name":"Specialty Van"}}
var Departments = []map[string]string{{"id":"sheriff","name":"Sheriff","colors":"green / white"},{"id":"police","name":"Police","colors":"black / white"},{"id":"motorpool","name":"Motor Pool","colors":"shared fleet"}}
