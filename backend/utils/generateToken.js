import jwt from "jsonwebtoken";

const generateToken = (id, sid) => {
  return jwt.sign({ id, sid }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });
};

export default generateToken;
