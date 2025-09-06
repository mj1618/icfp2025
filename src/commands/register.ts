import { register } from "../api";

const main = async () => {
  const response = await register({
    name: "CTO",
    pl: "Typescript",
    email: "matthew.stephen.james@gmail.com",
  });
  console.log(response);
};

main();
