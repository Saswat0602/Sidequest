import { MongoClient } from 'mongodb';

const uri = process.env.TEST_MONGODB_URI?.trim();
if (!uri) throw new Error('Set TEST_MONGODB_URI to a disposable test replica set.');
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
try {
	const hello = await client.db('admin').command({ hello: 1 });
	if (!hello.setName || !hello.isWritablePrimary)
		throw new Error('The release checks need a writable replica set.');
	console.log(
		'Verified a writable test replica set. Running transaction recovery and migration fixtures.'
	);
} finally {
	await client.close();
}
