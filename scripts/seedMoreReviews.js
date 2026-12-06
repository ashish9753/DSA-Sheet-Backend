// Refresh the 102 fictional review accounts created for the demo dataset.
// This is deliberately restricted to an isolated test/demo database.
const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');
const Review = require('../models/Review');

const SAMPLE_REVIEWS = [
  'The topic-wise list made it easier to decide what to practise next.',
  'Nice layout for a quick DSA revision session. The progress tracker is useful.',
  'I like having the common patterns collected in one place. Simple and handy.',
  'Good starting point for arrays and strings. I still use other resources too.',
  'The sheet feels organised. A few more explanations would make it even better.',
  'Helpful for keeping a daily routine. The checklist gives a small sense of progress.',
  'Clean collection of problems. I found the linked list section especially useful.',
  'Decent resource for interview prep. Some pages could load a bit faster on mobile.',
  'The categories make revision less random. Sahi hai for a quick practice plan.',
  'Useful set of questions, especially when I have limited time to practise.',
  'A good overview of the usual DSA topics. Would love to see more hints later.',
  'The tracker is a nice touch. It helps me remember where I left off.',
  'Straightforward and easy to use. I keep it open while planning my practice.',
  'Good effort putting these patterns together. The graph section could use more examples.',
  'Helpful for beginners who want a structured list instead of random questions.',
  'I like the dark theme and the simple topic navigation. Works well for revision.',
  'The questions cover the basics nicely. A few difficulty labels would help.',
  'Handy resource before a coding round. I use it to spot topics I need to revisit.',
  'Pretty useful overall. The mobile spacing could be improved on a couple of pages.',
  'Nice collection yaar. It keeps my practice sessions a little more focused.',
  'The DP section is a good checklist. More solution links would be a helpful addition.',
  'Simple idea, done well. I appreciate being able to mark questions as completed.',
  'Good for building consistency. I usually pick a topic and do a few questions.',
  'A useful revision companion, though I would like to see more advanced problems.',
  'The layout is clear and the list is easy to scan. Overall, quite helpful.',
  'I use this to track the basics before moving on to harder problems elsewhere.',
  'Nice work on the organisation. The sorting and topic sections save time.',
  'Helpful for placement preparation. It gives me a sensible order to follow.',
  'Good collection for a quick recap. The UI is clean, especially in dark mode.',
  'A decent DSA tracker. Adding short notes beside completed questions could help.'
];

const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Diya', 'Ishaan', 'Kavya',
  'Kunal', 'Meera', 'Nikhil', 'Riya', 'Sahil', 'Tanya', 'Varun', 'Zoya',
  'Aditya', 'Anika', 'Dev', 'Ira', 'Kabir', 'Maya', 'Neel', 'Pihu',
  'Rohan', 'Sana', 'Ved', 'Yash', 'Ishan', 'Naina', 'Aman', 'Isha',
  'Karan', 'Navya', 'Pranav', 'Simran', 'Abhay', 'Ishita', 'Manav', 'Tanvi',
  'Raj', 'Sanya', 'Vihaan', 'Aarohi', 'Harsh', 'Kiara', 'Ritvik', 'Shreya',
  'Dhruv', 'Nisha', 'Rajat', 'Sakshi', 'Anmol', 'Bhavya', 'Gautam', 'Jiya',
  'Mihir', 'Pari', 'Reyansh', 'Tara', 'Akhil', 'Esha', 'Jay', 'Lavanya',
  'Om', 'Pallav', 'Rhea', 'Samar', 'Atharv', 'Bina', 'Chirag', 'Gauri',
  'Madhav', 'Nandini', 'Rishi', 'Siddhi', 'Tejas', 'Vani', 'Apoorva', 'Bharat',
  'Eshan', 'Janvi', 'Laksh', 'Mitali', 'Naveen', 'Prisha', 'Raghav', 'Sonia',
  'Tushar', 'Uma', 'Veer', 'Yamini', 'Ankit', 'Charu', 'Deepak', 'Ila',
  'Mukul', 'Pooja', 'Suresh', 'Trisha', 'Anushka', 'Rohit'
];

async function refreshDemoReviews() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');

  await mongoose.connect(process.env.MONGODB_URI);
  const dbName = mongoose.connection.name;
  if (!/(^test$|demo|sandbox)/i.test(dbName)) {
    throw new Error(`Refusing to modify database "${dbName}"; use a test/demo database.`);
  }

  const reviews = await Review.find().sort({ createdAt: 1, _id: 1 });
  if (reviews.length !== 102) {
    throw new Error(`Expected exactly 102 demo reviews; found ${reviews.length}. No records changed.`);
  }

  const users = await User.find({ _id: { $in: reviews.map(review => review.user) } }).sort({ createdAt: 1, _id: 1 });
  if (users.length !== 102 || FIRST_NAMES.length !== reviews.length) {
    throw new Error(`Expected 102 reviewed demo users and names; found ${users.length} users. No records changed.`);
  }

  const now = new Date();
  const userById = new Map(users.map(user => [String(user._id), user]));
  const desiredUsernames = users.map((_, index) => `${FIRST_NAMES[index]}_${String(index + 1).padStart(3, '0')}`);
  const usernameConflicts = await User.find({
    username: { $in: desiredUsernames },
    _id: { $nin: users.map(user => user._id) }
  }).select('username').lean();
  if (usernameConflicts.length) {
    throw new Error('A generated demo username is already used by another account. No records changed.');
  }

  for (let index = 0; index < users.length; index += 1) {
    const review = reviews[index];
    const user = userById.get(String(review.user));
    const username = desiredUsernames[index];
    // Most samples fall within the last three months; the rest are deliberately older.
    const daysAgo = index < 77
      ? Math.round(index * 89 / 76)
      : 120 + (index - 77) * 25;
    const createdAt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);

    await User.collection.updateOne(
      { _id: user._id },
      { $set: { username, isDemo: true } }
    );
    await Review.collection.updateOne(
      { _id: review._id },
      {
        $set: {
          reviewText: SAMPLE_REVIEWS[index % SAMPLE_REVIEWS.length],
          isDemo: true,
          createdAt,
          updatedAt: createdAt
        }
      }
    );
  }

  console.log(`Refreshed ${reviews.length} fictional sample reviews in the isolated "${dbName}" database.`);
}

refreshDemoReviews()
  .catch(error => {
    console.error('Demo review refresh failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
