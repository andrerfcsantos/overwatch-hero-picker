import { HeroPerk } from "@/types/hero";

export const heroPerks: Record<string, HeroPerk> = {
  dva: {
    minor: ["Bunny Power", "Extended Boosters"],
    major: ["Shield System", "Precision Fusion"],
  },
  orisa: {
    minor: ["Defense Protocol", "Mobile Fortification"],
    major: ["Heavy Javelin", "Protective Barrier"],
  },
  reinhardt: {
    minor: ["Crusader's Fire", "Crusader's Resolve"],
    major: ["Shield Slam", "Ignited Fury"],
  },
  roadhog: {
    minor: ["Scrap Hook", "Shrapnel Launcher", "Here, Piggy Piggy"],
    major: ["Hogdrogen Exposure", "Pulled Pork", "Toxic Exhaust"],
    retired: { minor: ["Shrapnel Launcher"], major: ["Pulled Pork"] },
  },
  winston: {
    minor: ["Heavy Landing", "Electric Charge"],
    major: ["Chain Lightning", "Revitalizing Barrier"],
  },
  wreckingball: {
    minor: ["Multi-Ball", "Steamroller", "Pack Rat"],
    major: ["Hang Time", "Adaptive Barrier", "Steamroller"],
    retired: { minor: ["Steamroller"], major: ["Adaptive Barrier"] },
  },
  zarya: {
    minor: ["Jump-Ups", "Spotter"],
    major: ["Energy Lance", "Extra Oomph"],
  },
  bastion: {
    minor: ["Configuration Reload", "Smart Bomb"],
    major: ["Self-Repair", "Lindholm Explosives"],
  },
  doomfist: {
    minor: ["One-Two", "Survival of the Fittest"],
    major: ["Aftershock", "Power Matrix"],
  },
  genji: {
    minor: ["Swift Cuts", "Dragon's Thirst"],
    major: ["Meditation", "Blade Twisting"],
  },
  hanzo: {
    minor: ["Sonic Disruption", "Dragon Fury"],
    major: ["Frost Arrow", "Scatter Arrows"],
  },
  junkrat: {
    minor: ["Bomb Voyage", "Nitro Boost"],
    major: ["Frag Cannon", "Mine Recycling"],
  },
  cassidy: {
    minor: ["Giddy Up", "Bang Bang"],
    major: ["Silver Bullet", "Rollin' Round-Up"],
  },
  mei: {
    minor: ["Skating Rink", "Glacial Propulsion"],
    major: ["Cryo-Storm", "Deep Freeze"],
  },
  pharah: {
    minor: ["Helix Shields", "Concussive Force"],
    major: ["Fuel Stores", "Rocket Salvo"],
  },
  reaper: {
    minor: ["Soul Reaving", "Lingering Wraith"],
    major: ["Shadow Blink", "Trigger Finger"],
  },
  shion: {
    minor: ["Rapid Reload", "X Machina", "Survival Instinct"],
    major: ["Refuel", "Faces of Death"],
    retired: { minor: ["Rapid Reload"] },
  },
  sierra: {
    minor: ["Full Flight", "Tight Grip"],
    major: ["Medi-Drone", "Locked-In"],
  },
  soldier76: {
    minor: ["Tactical Salvo", "Helix Propulsion"],
    major: ["Stim Pack", "Full Stride"],
  },
  sombra: {
    minor: ["CTRL ALT ESC", "Encrypted Upload", "Life Hack"],
    major: [
      "High-Speed Bandwidth",
      "Viral Replication",
      "Data Packet",
      "Cybersecurity",
    ],
    retired: {
      minor: ["Encrypted Upload"],
      major: ["High-Speed Bandwidth", "Viral Replication"],
    },
  },
  symmetra: {
    minor: ["Perfect Alignment", "Sentry Capacity"],
    major: ["Hovering Barrier", "Shield Battery"],
  },
  torbjorn: {
    minor: ["Pre-Heated", "Hammer Time"],
    major: ["Overloaded Turret", "Anchor Bolts"],
  },
  tracer: {
    minor: ["Kinetic Reload", "Temporal Regen"],
    major: ["Quantum Entanglement", "Blink Packs"],
  },
  widowmaker: {
    minor: ["Sniper's Instinct", "Scoped Efficiency"],
    major: ["Widow's Bite", "Seeker Mine"],
  },
  ana: {
    minor: ["Speed Serum", "Groggy", "Local Anesthetic"],
    major: ["Headhunter", "Biotic Bounce"],
    retired: { minor: ["Groggy"] },
  },
  brigitte: {
    minor: ["Combat Medic", "Morale Boost"],
    major: ["Inspiring Strike", "Whiplash"],
  },
  lucio: {
    minor: ["Soundwave Rider", "Beat Drop"],
    major: ["Noise Violation", "Accelerando"],
  },
  mercy: {
    minor: ["Angelic Resurrection", "Winged Reach"],
    major: ["Chain Boost", "Double Dose"],
  },
  moira: {
    minor: ["Destruction's Divide", "Ethical Nourishment"],
    major: ["Phantom Step", "Reversal"],
  },
  zenyatta: {
    minor: ["Discordant Repair", "Ascendance"],
    major: ["Focused Destruction", "Dual Harmony"],
  },
  baptiste: {
    minor: ["Assault Burst", "Expanded Field"],
    major: ["Automated Healing", "Rocket Boots"],
  },
  sigma: {
    minor: ["Kinetic Cycle", "Hyper Regeneration"],
    major: ["Hyper Strike", "Levitation"],
  },
  ashe: {
    minor: ["Remote Detonator", "Double-Barreled"],
    major: ["Airburst", "Viper's Sting"],
  },
  echo: {
    minor: ["Aerial Munitions", "Partial Scan"],
    major: ["Focused Rush", "Full Salvo"],
  },
  sojourn: {
    minor: ["Deceleration Field", "Overcharged"],
    major: ["Dual Thrusters", "Friction Generators"],
  },
  junkerqueen: {
    minor: ["Rampant Charge", "Battle Shout"],
    major: ["Savage Satiation", "Willy-Willy"],
  },
  kiriko: {
    minor: ["Urgent Care", "Fortune Teller"],
    major: ["Ready Step", "Foxtrot"],
  },
  ramattra: {
    minor: ["Prolonged Barrier", "Relentless Form"],
    major: ["Nanite Repair", "Void Surge"],
  },
  lifeweaver: {
    minor: ["Petal Protection", "Dashing Escape"],
    major: ["Sow the Seed", "Superbloom"],
  },
  illari: {
    minor: ["Rapid Construction", "Summer Solstice"],
    major: ["Solar Flare", "Sunburn"],
  },
  mauga: {
    minor: ["Kinetic Bandolier", "Pyromaniac"],
    major: ["Firewalker", "Combat Fuel"],
  },
  venture: {
    minor: ["Deep Burrow", "Excavation Exhilaration"],
    major: ["Smart Extender", "Covered in Dirt"],
  },
  juno: {
    minor: ["Familiar Vitals", "Locked On"],
    major: ["Lift Off", "Faster Blaster"],
  },
  hazard: {
    minor: ["Reconstitution", "Anarchic Zeal"],
    major: ["Deep Leap", "Explosive Impalements"],
  },
  freja: {
    minor: ["Momentum Boost", "Relentless Barrage"],
    major: ["Rising Winds", "Aerial Recovery"],
  },
  anran: {
    minor: ["Smoulder", "Heat Shield"],
    major: ["Short Fuse", "Hungering Blaze"],
  },
  domina: {
    minor: ["Efficient Design", "Extended Power"],
    major: ["Disruptive Detonation", "Corporate Retreat"],
  },
  emre: {
    minor: ["Suppressive Security", "Enhanced Agility"],
    major: ["Heat Sink", "Cyber Adhesion"],
  },
  jetpackcat: {
    minor: ["Ulterior Motive", "Transport Shielding"],
    major: ["Purrfect Form", "Claws Out"],
  },
  mizuki: {
    minor: ["Wellspring", "Exposed Soul"],
    major: ["Resonant Return", "Quickstep"],
  },
  wuyang: {
    minor: ["Overflow", "Balance"],
    major: ["Ebb and Flow", "Falling Rain"],
  },
  vendetta: {
    minor: ["Extra Edge", "Raging Storm"],
    major: ["Relentless", "Siphoning Strike"],
  },
  dmon: {
    minor: ["Beast Within", "MEKA Mobility"],
    major: ["Overstrike", "Focused Fusion"],
  },
  doctrine: {
    minor: ["Saving Grace", "Sanguine Siphon"],
    major: ["Transfusion", "Cost of Life"],
  },
  hudson: {
    minor: ["Storm Protection", "Wiretap"],
    major: ["Static Recharge", "Knockout"],
  },
};
