import { MongoClient, type Db } from 'mongodb';

let clientPromise: Promise<MongoClient> | null = null;

/** Reutiliza la conexión entre invocaciones de la misma instancia de la función. */
export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Falta la variable MONGODB_URI');
  clientPromise ??= new MongoClient(uri).connect();
  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB ?? 'randomlocke');
}
