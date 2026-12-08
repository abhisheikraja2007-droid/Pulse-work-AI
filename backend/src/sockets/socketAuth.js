import jwt from "jsonwebtoken"

const socketAuth= (socket,next)=>{
    const token = socket.handshake.auth.token;
    if(!token){
        return next(new Error("Not authencticated"));
    }
    socket.user = jwt.verify(token,'some-random-long-string');
    next();
}

export default socketAuth;