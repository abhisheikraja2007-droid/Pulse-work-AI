import {Router} from "express"
import mongoose from "mongoose"
import multer from "multer"
import {v2 as cloudinary} from "cloudinary"
import Task from "../models/Task.js"
import Map from "../models/wsUserMap.js"
const router=Router()

const allowedImageTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/avif"
])

const attachmentUpload = multer({
    storage:multer.memoryStorage(),
    limits:{fileSize:10*1024*1024,files:5},
    fileFilter:(_req,file,callback)=>{
        if(!allowedImageTypes.has(file.mimetype)){
            return callback(new Error("Unsupported image type. Upload JPEG, PNG, GIF, WebP, or AVIF images."))
        }
        callback(null,true)
    }
})

const parseAttachments = (req,res,next)=>{
    attachmentUpload.array("attachments",5)(req,res,(error)=>{
        if(!error) return next()
        if(error instanceof multer.MulterError && error.code==="LIMIT_FILE_SIZE"){
            return res.status(400).json({message:"Each attachment must be 10 MB or smaller."})
        }
        return res.status(400).json({message:error.message})
    })
}

const uploadToCloudinary = (file,folder)=>new Promise((resolve,reject)=>{
    cloudinary.uploader.upload_stream({
        resource_type:"image",
        folder,
        use_filename:true,
        unique_filename:true,
        filename_override:file.originalname
    },(error,result)=>{
        if(error) return reject(error)
        if(!result) return reject(new Error("Cloudinary returned no upload result."))
        resolve(result)
    }).end(file.buffer)
})

const removeUploadedFiles = async (uploadedFiles)=>{
    const results=await Promise.allSettled(
        uploadedFiles.map(({result})=>cloudinary.uploader.destroy(
            result.public_id,
            {resource_type:"image"}
        ))
    )
    results.forEach((result)=>{
        if(result.status==="rejected"){
            console.error(
                "Could not clean up a Cloudinary upload:",
                result.reason?.message ?? result.reason
            )
        }
    })
}
router.get("/", async (req, res) => {
    try {
        const memberships = await Map.find({ userId: req.user.userId }).select("workspaceId").lean();
        const workspaceIds = memberships.map(({ workspaceId }) => workspaceId);
        const requestedWorkspaceId = req.query.workspaceId;

        if (requestedWorkspaceId) {
            if (!mongoose.isValidObjectId(requestedWorkspaceId)) {
                return res.status(400).json({ message: "Invalid workspace ID." });
            }
            if (!workspaceIds.some((id) => id.toString() === requestedWorkspaceId)) {
                return res.status(403).json({ message: "You are not a member of this workspace." });
            }
            const tasks = await Task.find({ workspaceId: requestedWorkspaceId }).sort({ createdAt: -1 });
            return res.json(tasks);
        }

        const tasks = await Task.find({ workspaceId: { $in: workspaceIds } }).sort({ createdAt: -1 });
        return res.json(tasks);
    } catch (error) {
        console.error("Could not load workspace tasks:", error.message);
        return res.status(500).json({ message: "Unable to load tasks." });
    }
});

router.get("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({message:"Invalid task ID."})
    }

    try {
        const task = await Task.findById(req.params.id);
        if (!task) {
            return res.status(404).json({message:"Task not found."})
        }
        if (!await Map.exists({ workspaceId: task.workspaceId, userId: req.user.userId })) {
            return res.status(403).json({ message: "You are not a member of this task's workspace." });
        }
        return res.json(task);
    } catch (error) {
        console.error("Could not load task details:", error.message);
        return res.status(500).json({message:"Unable to load task details."})
    }
});

router.post("/", async (req, res) => {
    const { title, description = "", status = "To do", owner, workspaceId } = req.body ?? {};
    if (typeof title !== "string" || title.trim().length < 3 || title.trim().length > 120) {
        return res.status(400).json({ message: "Task title must be between 3 and 120 characters." });
    }
    if (typeof owner !== "string" || !owner.trim()) {
        return res.status(400).json({ message: "Task owner is required." });
    }
    if (!mongoose.isValidObjectId(workspaceId)) {
        return res.status(400).json({ message: "Select a valid workspace for this task." });
    }
    if (!["To do", "In progress", "Done"].includes(status)) {
        return res.status(400).json({ message: "Select a valid task status." });
    }

    try {
        if (!await Map.exists({ workspaceId, userId: req.user.userId })) {
            return res.status(403).json({ message: "You are not a member of this workspace." });
        }
        const task = await Task.create({
            title: title.trim(),
            description: typeof description === "string" ? description : "",
            status,
            owner: owner.trim(),
            workspaceId,
            userId: req.user.userId,
            taskVisibility: "Public",
        });
        req.app.get("io")?.to(`workspace:${workspaceId}`).emit("task:created", task);
        return res.status(201).json(task);
    } catch (error) {
        console.error("Could not create workspace task:", error.message);
        return res.status(500).json({ message: "Unable to create task." });
    }
});

router.post("/:id/attachments",parseAttachments,async(req,res)=>{
    if(!req.files?.length){
        return res.status(400).json({message:"Select at least one attachment to upload."})
    }
    if(!mongoose.isValidObjectId(req.params.id)){
        return res.status(400).json({message:"Invalid task ID."})
    }

    let task
    try{
        task=await Task.findById(req.params.id)
    }catch(error){
        console.error("Could not find task for attachment upload:",error.message)
        return res.status(500).json({message:"Unable to find the task."})
    }
    if(!task){
        return res.status(404).json({message:"Task not found."})
    }
    if(!await Map.exists({workspaceId:task.workspaceId,userId:req.user.userId})){
        return res.status(403).json({message:"You are not a member of this task's workspace."})
    }

    const requiredCloudinaryVariables=[
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET"
    ]
    const missingVariables=requiredCloudinaryVariables.filter((name)=>!process.env[name])
    if(missingVariables.length){
        return res.status(503).json({
            message:`Cloudinary is not configured. Set ${missingVariables.join(", ")} in the backend environment.`
        })
    }

    cloudinary.config({
        cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
        api_key:process.env.CLOUDINARY_API_KEY,
        api_secret:process.env.CLOUDINARY_API_SECRET,
        secure:true
    })

    const uploadedFiles=[]
    try{
        for(const file of req.files){
            const result=await uploadToCloudinary(file,`pulseworks/tasks/${task._id}`)
            uploadedFiles.push({file,result})
        }
    }catch(error){
        await removeUploadedFiles(uploadedFiles)
        console.error("Cloudinary attachment upload failed:",error.message)
        return res.status(502).json({message:"Unable to upload attachments to Cloudinary."})
    }

    task.attachments.push(...uploadedFiles.map(({file,result})=>({
        name:file.originalname,
        url:result.secure_url,
        publicId:result.public_id,
        resourceType:result.resource_type,
        bytes:result.bytes,
        format:result.format
    })))

    try{
        await task.save()
    }catch(error){
        await removeUploadedFiles(uploadedFiles)
        console.error("Could not save task attachments:",error.message)
        return res.status(500).json({message:"Unable to save attachments to the task."})
    }

    req.app.get("io")?.to(`workspace:${task.workspaceId}`).emit("task:updated", task);
    return res.status(201).json({task})
});

router.delete("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Invalid task ID." });
    }
    try {
        const task = await Task.findById(req.params.id);
        if (!task) {
            return res.status(404).json({ message: "Task not found." });
        }
        if (!await Map.exists({ workspaceId: task.workspaceId, userId: req.user.userId })) {
            return res.status(403).json({ message: "You are not a member of this task's workspace." });
        }
        await task.deleteOne();
        req.app.get("io")?.to(`workspace:${task.workspaceId}`).emit("task:deleted", { _id: task._id });
        return res.json({ message: "Task deleted successfully." });
    } catch (error) {
        console.error("Could not delete task:", error.message);
        return res.status(500).json({ message: "Unable to delete task." });
    }
});

router.put("/:id", async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: "Invalid task ID." });
    }
    const updates = {};
    for (const field of ["title", "description", "status", "owner"]) {
        if (Object.prototype.hasOwnProperty.call(req.body ?? {}, field)) {
            updates[field] = req.body[field];
        }
    }
    if (updates.title !== undefined && (typeof updates.title !== "string" || updates.title.trim().length < 3 || updates.title.trim().length > 120)) {
        return res.status(400).json({ message: "Task title must be between 3 and 120 characters." });
    }
    if (updates.status !== undefined && !["To do", "In progress", "Done"].includes(updates.status)) {
        return res.status(400).json({ message: "Select a valid task status." });
    }
    if (updates.owner !== undefined && (typeof updates.owner !== "string" || !updates.owner.trim())) {
        return res.status(400).json({ message: "Task owner is required." });
    }
    if (updates.description !== undefined && typeof updates.description !== "string") {
        return res.status(400).json({ message: "Task description must be text." });
    }

    try {
        const task = await Task.findById(req.params.id);
        if (!task) {
            return res.status(404).json({ message: "Task not found." });
        }
        if (!await Map.exists({ workspaceId: task.workspaceId, userId: req.user.userId })) {
            return res.status(403).json({ message: "You are not a member of this task's workspace." });
        }
        Object.assign(task, updates);
        const updatedTask = await task.save();
        req.app.get("io")?.to(`workspace:${task.workspaceId}`).emit("task:updated", updatedTask);
        return res.json({ message: "Task updated successfully.", task: updatedTask });
    } catch (error) {
        console.error("Could not update task:", error.message);
        return res.status(500).json({ message: "Unable to update task." });
    }
});


export default router;