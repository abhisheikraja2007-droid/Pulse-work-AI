import mongoose from "mongoose"

const taskSchema =  new mongoose.Schema({
    title:{
        type:String,
        required:true,
        trim:true
    },
    owner:{
        type:String,
        required:true,
        trim:true
    },
    status:{
        type:String,
        enum:["To do","In progress","Done"],
        default:"To do"
    },
    taskVisibility:{
        type:String,
        enum:["Private","Public"],
        default: "Private"
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    description:{
        type: String,
        required:false
    },
    attachments:[{
        name:{
            type:String,
            required:true
        },
        url:{
            type:String,
            required:true
        },
        publicId:{
            type:String,
            required:true
        },
        resourceType:{
            type:String,
            required:true
        },
        bytes:{
            type:Number,
            required:true
        },
        format:{
            type:String,
            default:""
        }
    }],
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    }
}, { timestamps: true });


const Task = mongoose.model("Task",taskSchema,"tasks");//modelname, Schema, DB collection name

export default Task;