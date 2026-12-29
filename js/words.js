// Curated drawable prompt bank across 19 single-topic categories (1,000 unique prompts)
// Format per compact tuple: [word, difficulty (1=Easy, 2=Medium, 3=Hard), kids (1=yes, 0=no)]
(() => {
const FPP = (window.FPP = window.FPP || {});

const RAW_CATEGORIES = {
  'Animals': [
    ['Dog', 1, 1], ['Cat', 1, 1], ['Fish', 1, 1], ['Bird', 1, 1], ['Duck', 1, 1],
    ['Frog', 1, 1], ['Pig', 1, 1], ['Cow', 1, 1], ['Sheep', 1, 1], ['Horse', 1, 1],
    ['Lion', 1, 1], ['Bear', 1, 1], ['Mouse', 1, 1], ['Snake', 1, 1], ['Bee', 1, 1],
    ['Butterfly', 1, 1], ['Spider', 1, 1], ['Turtle', 1, 1], ['Shark', 1, 1], ['Whale', 1, 1],
    ['Elephant', 1, 1], ['Giraffe', 1, 1], ['Monkey', 1, 1], ['Rabbit', 1, 1], ['Owl', 1, 1],
    ['Penguin', 1, 1], ['Crab', 1, 1], ['Snail', 1, 1], ['Ladybug', 1, 1], ['Bat', 1, 1],
    ['Chicken', 1, 1], ['Goat', 1, 1], ['Fox', 1, 1], ['Deer', 1, 1], ['Worm', 1, 1],
    ['Octopus', 2, 1], ['Kangaroo', 2, 1], ['Flamingo', 2, 1], ['Dolphin', 2, 1], ['Crocodile', 2, 1],
    ['Zebra', 2, 1], ['Hippo', 2, 1], ['Rhino', 2, 1], ['Peacock', 2, 1], ['Parrot', 2, 1],
    ['Lobster', 2, 1], ['Jellyfish', 2, 1], ['Seahorse', 2, 1], ['Starfish', 2, 1], ['Squirrel', 2, 1],
    ['Hedgehog', 2, 1], ['Raccoon', 2, 1], ['Skunk', 2, 1], ['Beaver', 2, 1], ['Camel', 2, 1],
    ['Panda', 2, 1], ['Koala', 2, 1], ['Sloth', 2, 1], ['Gorilla', 2, 1], ['Tiger', 2, 1],
    ['Cheetah', 2, 1], ['Wolf', 2, 1], ['Moose', 2, 1], ['Seal', 2, 1], ['Walrus', 2, 1],
    ['Eagle', 2, 1], ['Swan', 2, 1], ['Pelican', 2, 1], ['Toucan', 2, 1], ['Pigeon', 2, 1],
    ['Ostrich', 2, 1], ['Caterpillar', 2, 1], ['Dragonfly', 2, 1], ['Mosquito', 2, 1], ['Scorpion', 2, 1],
    ['Chameleon', 3, 1], ['Platypus', 3, 1], ['Narwhal', 3, 1], ['Armadillo', 3, 1], ['Porcupine', 3, 1],
    ['Anteater', 3, 1], ['Flounder', 3, 0], ['Praying Mantis', 3, 1], ['Hammerhead Shark', 3, 1], ['Stingray', 3, 1],
    ['Hermit Crab', 3, 1], ['Bald Eagle', 3, 1], ['Hummingbird', 3, 1], ['Woodpecker', 3, 1], ['Vulture', 3, 0],
    ['Pufferfish', 3, 1], ['Clownfish', 3, 1], ['Swordfish', 3, 1], ['Meerkat', 3, 1], ['Alpaca', 3, 1],
    ['Llama', 2, 1], ['Opossum', 3, 0], ['Grasshopper', 3, 1], ['Firefly', 2, 1], ['Polar Bear', 2, 1],
    ['Grizzly Bear', 3, 1], ['Rooster', 2, 1], ['Turkey', 2, 1]
  ],
  'Creatures': [
    ['Dragon', 1, 1], ['Unicorn', 1, 1], ['Dinosaur', 1, 1], ['Mermaid', 1, 1], ['T-Rex', 2, 1],
    ['Bigfoot', 2, 1], ['Pegasus', 2, 1], ['Phoenix', 2, 1], ['Yeti', 2, 1], ['Kraken', 2, 1],
    ['Triceratops', 2, 1], ['Stegosaurus', 2, 1], ['Pterodactyl', 2, 1], ['Woolly Mammoth', 2, 1], ['Cyclops', 2, 1],
    ['Goblin', 2, 1], ['Sea Monster', 2, 1], ['Troll', 2, 1], ['Ogre', 2, 1], ['Gremlin', 2, 0],
    ['Werewolf', 3, 0], ['Loch Ness Monster', 3, 1], ['Centaur', 3, 0], ['Griffin', 3, 0], ['Minotaur', 3, 0],
    ['Sphinx', 3, 0], ['Gargoyle', 3, 0], ['Cerberus', 3, 0], ['Sabertooth', 3, 1], ['Velociraptor', 3, 1],
    ['Hydra', 3, 0], ['Medusa', 3, 0], ['Chupacabra', 3, 0], ['Manticore', 3, 0], ['Basilisk', 3, 0],
    ['Ankylosaurus', 3, 1]
  ],
  'Food': [
    ['Apple', 1, 1], ['Banana', 1, 1], ['Pizza', 1, 1], ['Burger', 1, 1], ['Hot Dog', 1, 1],
    ['Cake', 1, 1], ['Cookie', 1, 1], ['Donut', 1, 1], ['Ice Cream', 1, 1], ['Egg', 1, 1],
    ['Bread', 1, 1], ['Cheese', 1, 1], ['Grapes', 1, 1], ['Orange', 1, 1], ['Lemon', 1, 1],
    ['Carrot', 1, 1], ['Corn', 1, 1], ['Pie', 1, 1], ['Cupcake', 1, 1], ['Lollipop', 1, 1],
    ['Taco', 1, 1], ['French Fries', 1, 1], ['Popcorn', 1, 1], ['Watermelon', 1, 1], ['Strawberry', 1, 1],
    ['Cherry', 1, 1], ['Pineapple', 1, 1], ['Milk', 1, 1], ['Coffee', 1, 0], ['Ice Cube', 1, 1],
    ['Pancakes', 2, 1], ['Waffle', 2, 1], ['Spaghetti', 2, 1], ['Sushi', 2, 1], ['Pretzel', 2, 1],
    ['Croissant', 2, 1], ['Bagel', 2, 1], ['Muffin', 2, 1], ['Sandwich', 2, 1], ['Burrito', 2, 1],
    ['Nachos', 2, 1], ['Avocado', 2, 1], ['Broccoli', 2, 1], ['Mushroom', 2, 1], ['Onion', 2, 1],
    ['Tomato', 2, 1], ['Potato', 2, 1], ['Pumpkin', 2, 1], ['Peanuts', 2, 1], ['Pickle', 2, 1],
    ['Bacon', 2, 1], ['Steak', 2, 1], ['Fried Chicken', 2, 1], ['Shrimp', 2, 1], ['Candy Cane', 2, 1],
    ['Gummy Bear', 2, 1], ['Chocolate Bar', 2, 1], ['Marshmallows', 2, 1], ['Milkshake', 2, 1], ['Smoothie', 2, 1],
    ['Lemonade', 2, 1], ['Tea Bag', 2, 0], ['Ketchup', 2, 1], ['Mustard', 2, 1], ['Butter', 2, 1],
    ['Coconut', 2, 1], ['Kiwi', 2, 1], ['Mango', 2, 1], ['Macaroni', 2, 1], ['Corn Dog', 2, 1],
    ['Fortune Cookie', 3, 1], ['Cotton Candy', 3, 1], ['Banana Split', 3, 1], ['Grilled Cheese', 3, 1], ['Peanut Butter', 3, 1],
    ['Cinnamon Roll', 3, 1], ['Gingerbread Man', 3, 1], ['Deviled Egg', 3, 0], ['Onion Rings', 3, 1], ['Mozzarella Sticks', 3, 1],
    ['Chili Pepper', 3, 1], ['Artichoke', 3, 0], ['Asparagus', 3, 0], ['Eggplant', 3, 1], ['Pomegranate', 3, 0],
    ['Lobster Roll', 3, 0], ['Smores', 3, 1]
  ],
  'Kitchen': [
    ['Spoon', 1, 1], ['Fork', 1, 1], ['Knife', 1, 1], ['Plate', 1, 1], ['Cup', 1, 1],
    ['Bowl', 1, 1], ['Pot', 1, 1], ['Oven', 1, 1], ['Stove', 1, 1], ['Sponge', 1, 1],
    ['Toaster', 2, 1], ['Blender', 2, 1], ['Microwave', 2, 1], ['Frying Pan', 2, 1], ['Teapot', 2, 1],
    ['Rolling Pin', 2, 1], ['Cutting Board', 2, 1], ['Oven Mitt', 2, 1], ['Apron', 2, 1], ['Refrigerator', 2, 1],
    ['Salt Shaker', 2, 1], ['Chopsticks', 2, 1], ['Kettle', 2, 1], ['Spatula', 2, 1], ['Ladle', 2, 1],
    ['Kitchen Sink', 2, 1], ['Coffee Mug', 2, 1], ['Mixing Bowl', 2, 1], ['Measuring Cup', 2, 1], ['Dish Soap', 2, 1],
    ['Baking Sheet', 2, 1], ['Can Opener', 2, 1], ['Tongs', 2, 1], ['Ice Tray', 2, 1],
    ['Cheese Grater', 3, 1], ['Whisk', 3, 1], ['Corkscrew', 3, 0], ['Espresso Machine', 3, 0], ['Waffle Iron', 3, 1],
    ['Colander', 3, 1], ['Spice Rack', 3, 1], ['Pepper Mill', 3, 0], ['Stand Mixer', 3, 1], ['Slow Cooker', 3, 0],
    ['Peeler', 3, 1]
  ],
  'Movies': [
    ['Movie Ticket', 1, 1], ['3D Glasses', 1, 1], ['Frozen', 1, 1], ['Up', 1, 1], ['Barbie', 1, 1],
    ['Lightsaber', 2, 1], ['Movie Camera', 2, 1], ['Popcorn Bucket', 2, 1], ['Red Carpet', 2, 0], ['Oscar Trophy', 2, 0],
    ['Clapperboard', 2, 1], ['Film Reel', 2, 1], ['Director Chair', 2, 1], ['Drive-In Theater', 2, 0],
    ['Aladdin', 2, 1], ['Moana', 2, 1], ['Encanto', 2, 1], ['Monsters Inc', 2, 1], ['Home Alone', 2, 1],
    ['Jurassic Park', 3, 1], ['Toy Story', 3, 1], ['Finding Nemo', 3, 1], ['The Lion King', 3, 1], ['Ghostbusters', 3, 0],
    ['Back to the Future', 3, 0], ['Wizard of Oz', 3, 1], ['E.T.', 3, 1], ['Jaws', 3, 0], ['Titanic', 3, 0],
    ['Star Wars', 3, 1], ['Indiana Jones', 3, 0], ['Wall-E', 3, 1], ['Ratatouille', 3, 1], ['Kung Fu Panda', 3, 1],
    ['How to Train Your Dragon', 3, 1], ['Avatar', 3, 0], ['The Matrix', 3, 0], ['Rocky', 3, 0], ['Karate Kid', 3, 1],
    ['Top Gun', 3, 0], ['Forrest Gump', 3, 0], ['The Incredibles', 3, 1], ['Men in Black', 3, 0], ['Beauty and the Beast', 3, 1],
    ['The Little Mermaid', 3, 1], ['Nightmare Before Christmas', 3, 1]
  ],
  'Characters': [
    ['Pirate', 1, 1], ['Robot', 1, 1], ['Ghost', 1, 1], ['Witch', 1, 1], ['Clown', 1, 1],
    ['King', 1, 1], ['Queen', 1, 1], ['Princess', 1, 1], ['Knight', 1, 1], ['Ninja', 1, 1],
    ['Cowboy', 1, 1], ['Alien', 1, 1], ['Monster', 1, 1], ['Vampire', 1, 1], ['Zombie', 1, 0],
    ['Superhero', 1, 1], ['Wizard', 1, 1], ['Fairy', 1, 1], ['Angel', 1, 1], ['Snowman', 1, 1],
    ['Santa Claus', 1, 1], ['Astronaut', 1, 1], ['Detective', 1, 1], ['Chef', 1, 1], ['Doctor', 1, 1],
    ['Spider-Man', 2, 1], ['Batman', 2, 1], ['Superman', 2, 1], ['Pikachu', 2, 1], ['Mario', 2, 1],
    ['Sonic', 2, 1], ['Mickey Mouse', 2, 1], ['SpongeBob', 2, 1], ['Shrek', 2, 1], ['Minion', 2, 1],
    ['Darth Vader', 2, 1], ['Yoda', 2, 1], ['Harry Potter', 2, 1], ['Elsa', 2, 1], ['Simba', 2, 1],
    ['Woody', 2, 1], ['Buzz Lightyear', 2, 1], ['Scooby-Doo', 2, 1], ['Homer Simpson', 2, 0], ['Bart Simpson', 2, 0],
    ['Snoopy', 2, 1], ['Garfield', 2, 1], ['Pac-Man', 2, 1], ['Minecraft Creeper', 2, 1], ['King Kong', 2, 1],
    ['Godzilla', 2, 1], ['Frankenstein', 2, 1], ['Mummy', 2, 1], ['Genie', 2, 1], ['Leprechaun', 2, 1],
    ['Hulk', 2, 1], ['Baby Yoda', 2, 1], ['Dracula', 2, 1], ['Scarecrow', 2, 1], ['Samurai', 2, 1],
    ['Viking', 2, 1], ['Caveman', 2, 1], ['Mermaid Princess', 2, 1],
    ['Charlie Brown', 3, 1], ['Winnie the Pooh', 3, 1], ['Pinocchio', 3, 1], ['Cinderella', 3, 1], ['Robin Hood', 3, 1],
    ['Peter Pan', 3, 1], ['Captain Hook', 3, 1], ['Iron Man', 3, 1], ['Captain America', 3, 1], ['Thor', 3, 1],
    ['Groot', 3, 1], ['Wednesday Addams', 3, 0], ['Sherlock Holmes', 3, 0], ['Tin Man', 3, 1], ['Gladiator', 3, 0],
    ['Mad Scientist', 3, 1]
  ],
  'Actions': [
    ['Running', 1, 1], ['Jumping', 1, 1], ['Swimming', 1, 1], ['Sleeping', 1, 1], ['Eating', 1, 1],
    ['Dancing', 1, 1], ['Singing', 1, 1], ['Reading', 1, 1], ['Writing', 1, 1], ['Painting', 1, 1],
    ['Fishing', 1, 1], ['Cooking', 1, 1], ['Driving', 1, 1], ['Flying', 1, 1], ['Crying', 1, 1],
    ['Laughing', 1, 1], ['Climbing', 1, 1], ['Kicking', 1, 1], ['Throwing', 1, 1], ['Catching', 1, 1],
    ['Thumbs Up', 1, 1],
    ['Hula Hooping', 2, 1], ['Jump Rope', 2, 1], ['Hopscotch', 2, 1], ['Hide and Seek', 2, 1], ['Tug of War', 2, 1],
    ['Pillow Fight', 2, 1], ['Snowball Fight', 2, 1], ['Sledding', 2, 1], ['Juggling', 2, 1], ['Magic Trick', 2, 1],
    ['Walking the Dog', 2, 1], ['Mowing the Lawn', 2, 1], ['Vacuuming', 2, 1], ['Washing Dishes', 2, 1], ['Brushing Teeth', 2, 1],
    ['Taking a Selfie', 2, 1], ['Blowing Bubbles', 2, 1], ['Flying a Kite', 2, 1], ['Building a Sandcastle', 2, 1], ['Campfire Singalong', 2, 1],
    ['Trick or Treating', 2, 1], ['Opening Presents', 2, 1], ['Blowing Out Candles', 2, 1], ['Yoga', 2, 1], ['Ballet', 2, 1],
    ['Sneezing', 2, 1], ['Yawning', 2, 1], ['Whistling', 2, 1], ['Winking', 2, 1], ['High Five', 2, 1],
    ['Handshake', 2, 1], ['Cartwheel', 2, 1], ['Handstand', 2, 1],
    ['Bungee Jumping', 3, 0], ['Skydiving', 3, 1], ['Scuba Diving', 3, 1], ['Snorkeling', 3, 1], ['Hang Gliding', 3, 1],
    ['Parachuting', 3, 1], ['Tightrope Walking', 3, 1], ['Moonwalking', 3, 1], ['Breakdancing', 3, 1], ['Tap Dancing', 3, 1],
    ['Somersault', 3, 1], ['Arm Wrestling', 3, 1]
  ],
  'Sports': [
    ['Soccer', 1, 1], ['Basketball', 1, 1], ['Baseball', 1, 1], ['Tennis', 1, 1], ['Football', 1, 1],
    ['Golf', 1, 1], ['Bowling', 1, 1], ['Boxing', 1, 1], ['Skiing', 1, 1], ['Surfing', 1, 1],
    ['Dodgeball', 1, 1], ['Kickball', 1, 1],
    ['Skateboarding', 2, 1], ['Snowboarding', 2, 1], ['Ice Skating', 2, 1], ['Roller Skating', 2, 1], ['Cycling', 2, 1],
    ['Kayaking', 2, 1], ['Rock Climbing', 2, 1], ['Horseback Riding', 2, 1], ['Weightlifting', 2, 1], ['Karate', 2, 1],
    ['Archery', 2, 1], ['Table Tennis', 2, 1], ['Volleyball', 2, 1], ['Hockey', 2, 1], ['Softball', 2, 1],
    ['Cheerleading', 2, 1], ['Marathon', 2, 1], ['Diving', 2, 1], ['Rowing', 2, 1], ['BMX', 2, 1],
    ['Fencing', 3, 1], ['Gymnastics', 3, 1], ['Figure Skating', 3, 1], ['High Jump', 3, 1], ['Long Jump', 3, 1],
    ['Relay Race', 3, 1], ['Water Skiing', 3, 1], ['Windsurfing', 3, 1], ['Badminton', 3, 1], ['Lacrosse', 3, 1],
    ['Cricket', 3, 0], ['Rugby', 3, 0], ['Wrestling', 3, 0], ['Sumo Wrestling', 3, 1], ['Track and Field', 3, 1],
    ['Pole Vault', 3, 1], ['Javelin', 3, 1], ['Hurdles', 3, 1], ['Shot Put', 3, 1], ['Triathlon', 3, 0],
    ['Curling', 3, 0], ['Bobsled', 3, 1], ['Water Polo', 3, 1], ['Motocross', 3, 1], ['Pickleball', 3, 1],
    ['Field Hockey', 3, 1], ['Disc Golf', 3, 1]
  ],
  'Places': [
    ['House', 1, 1], ['School', 1, 1], ['Castle', 1, 1], ['Farm', 1, 1], ['Park', 1, 1],
    ['Zoo', 1, 1], ['City', 1, 1], ['Bridge', 1, 1], ['Road', 1, 1], ['Tent', 1, 1],
    ['Lighthouse', 2, 1], ['Windmill', 2, 1], ['Barn', 2, 1], ['Igloo', 2, 1], ['Treehouse', 2, 1],
    ['Skyscraper', 2, 1], ['Pyramid', 2, 1], ['Eiffel Tower', 2, 1], ['Statue of Liberty', 2, 1],
    ['Hospital', 2, 1], ['Fire Station', 2, 1], ['Police Station', 2, 1], ['Library', 2, 1], ['Museum', 2, 1],
    ['Movie Theater', 2, 1], ['Restaurant', 2, 1], ['Grocery Store', 2, 1], ['Bakery', 2, 1], ['Coffee Shop', 2, 0],
    ['Playground', 2, 1], ['Water Park', 2, 1], ['Amusement Park', 2, 1], ['Carnival', 2, 1], ['Circus Tent', 2, 1],
    ['Football Stadium', 2, 1], ['Bowling Alley', 2, 1], ['Ice Rink', 2, 1], ['Swimming Pool', 2, 1], ['Airport', 2, 1],
    ['Train Station', 2, 1], ['Gas Station', 2, 1], ['Haunted House', 2, 1], ['Graveyard', 2, 0],
    ['Aquarium', 2, 1], ['Skate Park', 2, 1], ['Campground', 2, 1], ['Log Cabin', 2, 1],
    ['Great Wall', 3, 1], ['Subway', 3, 0], ['Mount Rushmore', 3, 1], ['Golden Gate Bridge', 3, 1], ['Big Ben', 3, 1],
    ['Colosseum', 3, 0], ['Taj Mahal', 3, 1], ['Space Station', 3, 1], ['Moon Base', 3, 1], ['Greenhouse', 3, 1],
    ['Botanical Garden', 3, 0], ['Observatory', 3, 0], ['Boardwalk', 3, 1]
  ],
  'Nature': [
    ['Sun', 1, 1], ['Moon', 1, 1], ['Star', 1, 1], ['Cloud', 1, 1], ['Rain', 1, 1],
    ['Rainbow', 1, 1], ['Snow', 1, 1], ['Tree', 1, 1], ['Flower', 1, 1], ['Grass', 1, 1],
    ['Mountain', 1, 1], ['Ocean', 1, 1], ['Beach', 1, 1], ['Island', 1, 1], ['River', 1, 1],
    ['Lake', 1, 1], ['Forest', 1, 1], ['Desert', 1, 1], ['Volcano', 1, 1], ['Cave', 1, 1],
    ['Waterfall', 2, 1], ['Canyon', 2, 1], ['Glacier', 2, 1], ['Swamp', 2, 1], ['Jungle', 2, 1],
    ['Cactus', 2, 1], ['Palm Tree', 2, 1], ['Pine Tree', 2, 1], ['Acorn', 2, 1], ['Sunflower', 2, 1],
    ['Rose', 2, 1], ['Tulip', 2, 1], ['Clover', 2, 1], ['Tornado', 2, 1], ['Lightning', 2, 1],
    ['Hurricane', 2, 1], ['Earthquake', 2, 1], ['Sunrise', 2, 1], ['Sunset', 2, 1], ['Shooting Star', 2, 1],
    ['Planet', 2, 1], ['Saturn', 2, 1], ['Earth', 2, 1], ['Solar System', 2, 1], ['Black Hole', 2, 0],
    ['Coral Reef', 3, 1], ['Oasis', 3, 1], ['Geyser', 3, 1], ['Avalanche', 3, 1], ['Northern Lights', 3, 1]
  ],
  'Objects': [
    ['Ball', 1, 1], ['Book', 1, 1], ['Phone', 1, 1], ['Clock', 1, 1], ['Key', 1, 1],
    ['Door', 1, 1], ['Window', 1, 1], ['Chair', 1, 1], ['Table', 1, 1], ['Bed', 1, 1],
    ['Lamp', 1, 1], ['Hat', 1, 1], ['Shoe', 1, 1], ['Glasses', 1, 1], ['Crown', 1, 1],
    ['Sword', 1, 1], ['Shield', 1, 1], ['Balloon', 1, 1], ['Kite', 1, 1], ['Gift', 1, 1],
    ['Candle', 1, 1], ['Umbrella', 1, 1], ['Pencil', 1, 1], ['Crayon', 1, 1], ['Bell', 1, 1],
    ['Coin', 1, 1],
    ['Magic Wand', 2, 1], ['Treasure Chest', 2, 1], ['Swing Set', 2, 1], ['Camera', 2, 1], ['Television', 2, 1],
    ['Laptop', 2, 1], ['Headphones', 2, 1], ['Microphone', 2, 1], ['Guitar', 2, 1], ['Piano', 2, 1],
    ['Drums', 2, 1], ['Trumpet', 2, 1], ['Violin', 2, 1], ['Backpack', 2, 1], ['Suitcase', 2, 1],
    ['Flashlight', 2, 1], ['Binoculars', 2, 1], ['Telescope', 2, 1], ['Microscope', 2, 1], ['Compass', 2, 1],
    ['Map', 2, 1], ['Magnifying Glass', 2, 1], ['Hourglass', 2, 1], ['Hammer', 2, 1], ['Screwdriver', 2, 1],
    ['Wrench', 2, 1], ['Saw', 2, 1], ['Paintbrush', 2, 1], ['Scissors', 2, 1], ['Ruler', 2, 1],
    ['Globe', 2, 1], ['Anchor', 2, 1], ['Trophy', 2, 1], ['Medal', 2, 1], ['Diamond', 2, 1],
    ['Ring', 2, 1], ['Necklace', 2, 1], ['Watch', 2, 1], ['Wallet', 2, 0], ['Wheelchair', 2, 1],
    ['Stroller', 2, 1], ['Shopping Cart', 2, 1], ['Lawnmower', 2, 1], ['Washing Machine', 2, 1],
    ['Ferris Wheel', 3, 1], ['Roller Coaster', 3, 1], ['Catapult', 3, 1], ['Periscope', 3, 1], ['Gramophone', 3, 0],
    ['Typewriter', 3, 0], ['Sewing Machine', 3, 1], ['Saxophone', 3, 1], ['Accordion', 3, 1], ['Chandelier', 3, 0],
    ['Grandfather Clock', 3, 1], ['Vending Machine', 3, 1], ['Fire Extinguisher', 3, 1]
  ],
  'Vehicles': [
    ['Car', 1, 1], ['Bus', 1, 1], ['Train', 1, 1], ['Plane', 1, 1], ['Boat', 1, 1],
    ['Bike', 1, 1], ['Truck', 1, 1], ['Rocket', 1, 1], ['Tricycle', 1, 1], ['Rowboat', 1, 1],
    ['Helicopter', 2, 1], ['Submarine', 2, 1], ['Sailboat', 2, 1], ['Canoe', 2, 1], ['Hot Air Balloon', 2, 1],
    ['Fire Truck', 2, 1], ['Police Car', 2, 1], ['Ambulance', 2, 1], ['School Bus', 2, 1], ['Tractor', 2, 1],
    ['Bulldozer', 2, 1], ['Dump Truck', 2, 1], ['Motorcycle', 2, 1], ['Scooter', 2, 1], ['Skateboard', 2, 1],
    ['Spaceship', 2, 1], ['UFO', 2, 1], ['Monster Truck', 2, 1], ['Limousine', 2, 0], ['Golf Cart', 2, 1],
    ['Pirate Ship', 2, 1], ['Batmobile', 2, 1], ['Speedboat', 2, 1], ['Cruise Ship', 2, 1], ['Tow Truck', 2, 1],
    ['Garbage Truck', 2, 1], ['Ice Cream Truck', 2, 1], ['Food Truck', 2, 1], ['Space Shuttle', 2, 1], ['Blimp', 2, 1],
    ['Unicycle', 2, 1], ['Tandem Bike', 2, 1], ['Snowmobile', 2, 1], ['Forklift', 2, 1], ['Trolley', 2, 1],
    ['Snowplow', 3, 1], ['Cable Car', 3, 1], ['Hoverboard', 3, 1], ['Jet Ski', 3, 1], ['Zeppelin', 3, 0],
    ['Stagecoach', 3, 1], ['Chariot', 3, 1], ['Gondola', 3, 1], ['Tugboat', 3, 1], ['Biplane', 3, 1],
    ['Fighter Jet', 3, 1], ['Lunar Rover', 3, 1], ['Cement Mixer', 3, 1], ['Monorail', 3, 1], ['Rickshaw', 3, 0],
    ['Segway', 3, 1]
  ],
  'Idioms': [
    ['Busy Bee', 1, 1], ['Early Bird', 2, 1], ['Night Owl', 2, 1], ['Couch Potato', 2, 0], ['Butterfingers', 2, 1],
    ['Copycat', 2, 1], ['Piece of Cake', 2, 1], ['Raining Cats and Dogs', 2, 1], ['Time Flies', 2, 1], ['Spill the Beans', 2, 1],
    ['Sweet Tooth', 2, 1], ['Green Thumb', 2, 1], ['Brain Freeze', 2, 1], ['Cloud Nine', 2, 1], ['Hold Your Horses', 2, 1],
    ['When Pigs Fly', 2, 1], ['Break the Ice', 2, 1], ['Over the Moon', 2, 1], ['Hit the Hay', 2, 1], ['Zip Your Lips', 2, 1],
    ['Break a Leg', 3, 0], ['Cold Feet', 3, 0], ['Elephant in the Room', 3, 1], ['Heartbreak', 3, 0], ['Fish Out of Water', 3, 1],
    ['Underdog', 3, 0], ['Handshake Deal', 3, 0], ['Walk on Water', 3, 0], ['Apple of My Eye', 3, 0], ['On Thin Ice', 3, 0],
    ['Under the Weather', 3, 1], ['Needle in a Haystack', 3, 1], ['Cat Got Your Tongue', 3, 1], ['Cry Over Spilled Milk', 3, 1], ['Bite the Bullet', 3, 0],
    ['Barking Up the Wrong Tree', 3, 1], ['Pulling Your Leg', 3, 0], ['Let the Cat Out of the Bag', 3, 1], ['Hit the Nail on the Head', 3, 0], ['Once in a Blue Moon', 3, 1],
    ['Burn the Midnight Oil', 3, 0], ['Cost an Arm and a Leg', 3, 0], ['Jump on the Bandwagon', 3, 0], ['Add Fuel to the Fire', 3, 0], ['Walking on Eggshells', 3, 0],
    ['Skeleton in the Closet', 3, 0], ['Frog in Your Throat', 3, 1]
  ],
  'Compound Words': [
    ['Raindrop', 1, 1], ['Raincoat', 1, 1], ['Snowball', 1, 1], ['Sandcastle', 1, 1], ['Toothbrush', 1, 1],
    ['Sunglasses', 1, 1], ['Mailbox', 1, 1], ['Seashell', 1, 1], ['Moonlight', 1, 1], ['Doghouse', 1, 1],
    ['Birdhouse', 1, 1], ['Snowflake', 1, 1], ['Footprint', 1, 1], ['Teacup', 1, 1], ['Bookmark', 1, 1],
    ['Firewood', 1, 1], ['Fishbowl', 1, 1], ['Starlight', 1, 1], ['Bedroom', 1, 1], ['Bathroom', 1, 1],
    ['Lunchbox', 1, 1], ['Honeybee', 1, 1],
    ['Wheelbarrow', 2, 1], ['Sunburn', 2, 1], ['Doorstep', 2, 1], ['Keychain', 2, 1], ['Bookworm', 2, 1],
    ['Brainstorm', 2, 1], ['Catfish', 2, 1], ['Goldfish', 2, 1], ['Blowfish', 2, 1], ['Snowstorm', 2, 1],
    ['Fireworks', 2, 1], ['Keyboard', 2, 1], ['Lipstick', 2, 0], ['Necktie', 2, 1], ['Earring', 2, 1],
    ['Shoelace', 2, 1], ['Doorbell', 2, 1], ['Sandbox', 2, 1], ['Jellybean', 2, 1], ['Blueberry', 2, 1],
    ['Blackberry', 2, 1], ['Rattlesnake', 2, 1], ['Bullfrog', 2, 1], ['Moonbeam', 2, 1], ['Piggy Bank', 2, 1],
    ['Bullseye', 2, 1], ['Freeze Tag', 2, 1], ['Blindfold', 2, 1], ['Rollercoaster', 2, 1], ['Beanbag', 2, 1],
    ['Rocking Chair', 2, 1], ['Bunk Bed', 2, 1], ['Sleeping Bag', 2, 1], ['Iceberg', 2, 1], ['Thunderstorm', 2, 1],
    ['Paper Airplane', 2, 1], ['Rubber Duck', 2, 1], ['Disco Ball', 2, 1], ['Treasure Map', 2, 1], ['Magic Carpet', 2, 1],
    ['Catnap', 2, 1], ['Doggy Paddle', 2, 1], ['Monkey Bars', 2, 1], ['Jumping Jack', 2, 1], ['Sweetheart', 2, 1],
    ['Moonwalk', 2, 1],
    ['Shortcut', 3, 1], ['Treadmill', 3, 0], ['Quicksand', 3, 1], ['Trapdoor', 3, 1], ['Jack-in-the-Box', 3, 1],
    ['Merry-Go-Round', 3, 1], ['Waterbed', 3, 0], ['Lawn Flamingo', 3, 0], ['Time Machine', 3, 1]
  ],
  'Clothing': [
    ['Shirt', 1, 1], ['Pants', 1, 1], ['Dress', 1, 1], ['Socks', 1, 1], ['Boots', 1, 1],
    ['Scarf', 1, 1], ['Mittens', 1, 1], ['Jacket', 1, 1],
    ['Sweater', 2, 1], ['Hoodie', 2, 1], ['Beanie', 2, 1], ['Flip-Flops', 2, 1], ['Cowboy Hat', 2, 1],
    ['Rain Boots', 2, 1], ['Overalls', 2, 1], ['Bow Tie', 2, 1], ['Swimsuit', 2, 1], ['Pajamas', 2, 1],
    ['Cape', 2, 1],
    ['Tuxedo', 3, 0], ['Sombrero', 3, 1]
  ],
  'Music': [
    ['Music Note', 1, 1], ['Flute', 1, 1], ['Harp', 1, 1], ['Banjo', 1, 1], ['Whistle', 1, 1],
    ['Harmonica', 2, 1], ['Xylophone', 2, 1], ['Tambourine', 2, 1], ['Ukulele', 2, 1], ['Maracas', 2, 1],
    ['Tuba', 2, 1], ['Clarinet', 2, 1], ['Cymbals', 2, 1], ['Boombox', 2, 1], ['Vinyl Record', 2, 0],
    ['Electric Guitar', 2, 1],
    ['Bagpipes', 3, 1], ['Metronome', 3, 0], ['Conductor', 3, 1], ['Karaoke', 3, 1]
  ],
  'Jobs': [
    ['Teacher', 1, 1], ['Farmer', 1, 1], ['Pilot', 1, 1], ['Baker', 1, 1], ['Painter', 1, 1],
    ['Firefighter', 2, 1], ['Police Officer', 2, 1], ['Dentist', 2, 1], ['Lifeguard', 2, 1], ['Mechanic', 2, 1],
    ['Mail Carrier', 2, 1], ['Barber', 2, 1], ['Gardener', 2, 1], ['Referee', 2, 1], ['Magician', 2, 1],
    ['Zookeeper', 2, 1],
    ['Veterinarian', 3, 1], ['Photographer', 3, 1], ['Carpenter', 3, 1], ['Architect', 3, 0]
  ],
  'Holidays': [
    ['Christmas Tree', 1, 1], ['Easter Egg', 1, 1], ['Birthday Cake', 1, 1], ['Party Hat', 1, 1], ['Sleigh', 1, 1],
    ['Reindeer', 1, 1],
    ['Jack-o-Lantern', 2, 1], ['Stocking', 2, 1], ['Wreath', 2, 1], ['Candy Corn', 2, 1], ['Gingerbread House', 2, 1],
    ['Snow Globe', 2, 1], ['Shamrock', 2, 1], ['Cupid', 2, 1], ['Pinata', 2, 1], ['Confetti', 2, 1],
    ['Menorah', 3, 1], ['Dreidel', 3, 1], ['Mistletoe', 3, 0], ['New Year Ball', 3, 1]
  ],
  'Space': [
    ['Comet', 1, 1], ['Meteor', 1, 1], ['Satellite', 1, 1], ['Starship', 1, 1], ['Moon Crater', 1, 1],
    ['Asteroid', 2, 1], ['Eclipse', 2, 1], ['Constellation', 2, 1], ['Space Helmet', 2, 1], ['Mars Rover', 2, 1],
    ['Milky Way', 2, 1], ['Rocket Launch', 2, 1], ['Spacewalk', 2, 1], ['Solar Flare', 2, 0], ['Ringed Planet', 2, 1],
    ['Supernova', 3, 0], ['Zero Gravity', 3, 1], ['Moon Landing', 3, 1], ['Alien Abduction', 3, 0], ['Wormhole', 3, 0]
  ]
};

// Deduplicate case-insensitively while building exported WORD_BANK
const seenWords = new Set();
const WORD_BANK = [];

for (const [category, items] of Object.entries(RAW_CATEGORIES)) {
  for (const [rawWord, difficulty, kids] of items) {
    const word = rawWord.replace(/^[a-z]/, (c) => c.toUpperCase());
    const key = word.trim().toLowerCase();
    if (seenWords.has(key)) continue;
    seenWords.add(key);
    WORD_BANK.push({
      word,
      category,
      difficulty,
      kids: Boolean(kids)
    });
  }
}

const STORAGE_KEY = 'fpp_seen_words_v1';

class WordDeck {
  constructor() {
    this.seen = this._loadSeen();
  }

  _loadSeen() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
      return new Set();
    }
  }

  _saveSeen() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.seen]));
    } catch {
      // Ignore storage quota issues
    }
  }

  markUsed(word) {
    if (!word) return;
    this.seen.add(word.toLowerCase());
    this._saveSeen();
  }

  resetHistory() {
    this.seen.clear();
    this._saveSeen();
  }

  /**
   * Picks 3 balanced choices: 1 Easy (100), 1 Medium (200), 1 Hard (300)
   * from distinct categories whenever possible, avoiding recently played words.
   */
  drawChoices({ kidsOnly = false, excludeSession = new Set() } = {}) {
    const pool = WORD_BANK.filter((entry) => (!kidsOnly || entry.kids));

    const pickByDifficulty = (diff, usedCategories) => {
      let candidates = pool.filter(
        (e) =>
          e.difficulty === diff &&
          !this.seen.has(e.word.toLowerCase()) &&
          !excludeSession.has(e.word.toLowerCase())
      );

      if (candidates.length === 0) {
        // Clear persistent history for this tier if exhausted, keep session exclusion
        candidates = pool.filter(
          (e) => e.difficulty === diff && !excludeSession.has(e.word.toLowerCase())
        );
      }

      if (candidates.length === 0) {
        candidates = pool.filter((e) => e.difficulty === diff);
      }

      const diverse = candidates.filter((e) => !usedCategories.has(e.category));
      const finalList = diverse.length > 0 ? diverse : candidates;
      const chosen = finalList[Math.floor(Math.random() * finalList.length)];
      if (chosen) {
        usedCategories.add(chosen.category);
        excludeSession.add(chosen.word.toLowerCase());
      }
      return chosen;
    };

    const usedCategories = new Set();
    const easy = pickByDifficulty(1, usedCategories);
    const medium = pickByDifficulty(2, usedCategories);
    const hard = pickByDifficulty(3, usedCategories);

    return [easy, medium, hard].filter(Boolean).map((item) => ({
      word: item.word,
      category: item.category,
      difficulty: item.difficulty,
      points: item.difficulty * 100
    }));
  }
}

FPP.WORD_BANK = WORD_BANK;
FPP.WordDeck = WordDeck;
})();
