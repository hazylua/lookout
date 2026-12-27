import { expect, test } from "bun:test";

import { answersQueries, migrate, openDatabase } from "./database";

const createDogs = { id: "0001_dogs", sql: "CREATE TABLE dogs (name TEXT NOT NULL) STRICT" };
const addAge = { id: "0002_age", sql: "ALTER TABLE dogs ADD COLUMN age INTEGER" };

test("starts with an empty migrations table", () => {
  const database = openDatabase(":memory:");
  expect(migrate(database, [])).toEqual([]);
  expect(database.query("SELECT * FROM migrations").all()).toEqual([]);
});

test("applies each migration once, in order", () => {
  const database = openDatabase(":memory:");
  expect(migrate(database, [createDogs])).toEqual(["0001_dogs"]);
  expect(migrate(database, [createDogs, addAge])).toEqual(["0002_age"]);
  expect(migrate(database, [createDogs, addAge])).toEqual([]);
  database.run("INSERT INTO dogs (name, age) VALUES ('Rex', 3)");
  expect(database.query("SELECT * FROM dogs").all()).toEqual([{ name: "Rex", age: 3 }]);
});

test("a failing migration leaves the database as it was", () => {
  const database = openDatabase(":memory:");
  const broken = { id: "0002_broken", sql: "ALTER TABLE cats ADD COLUMN age INTEGER" };
  expect(() => migrate(database, [createDogs, broken])).toThrow();
  expect(database.query("SELECT * FROM migrations").all()).toEqual([]);
  expect(migrate(database, [createDogs])).toEqual(["0001_dogs"]);
});

test("a closed database doesn't answer", () => {
  const database = openDatabase(":memory:");
  migrate(database, []);
  expect(answersQueries(database)).toBe(true);
  database.close();
  expect(answersQueries(database)).toBe(false);
});
