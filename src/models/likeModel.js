import mongoose, { model, Schema } from 'mongoose'

const likeSchema = new Schema({
    post:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'post',
        required:true
    },
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'user',
        required:true
    }
})

// One like per user per post. The unique index also guards against duplicate
// writes when two requests race past the controller's existence check.
likeSchema.index({ post: 1, user: 1 }, { unique: true })

export const likeModel = model("like" , likeSchema)