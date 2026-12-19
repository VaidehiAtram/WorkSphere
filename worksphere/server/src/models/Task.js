import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 4000, default: "" },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["todo", "in_progress", "in_review", "blocked", "done", "cancelled"],
      default: "todo",
      required: true
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
      required: true
    },
    dueDate: { type: Date, default: null },
    blockedReason: { type: String, trim: true, maxlength: 1000, default: "" },
    isActive: { type: Boolean, default: true, required: true }
  },
  { timestamps: true }
);

taskSchema.index({ projectId:  1, isActive: 1, status: 1, createdAt: -1 });
taskSchema.index({ assigneeId: 1, isActive: 1, status: 1, dueDate: 1 });
taskSchema.index({ isActive: 1, status: 1, dueDate: 1 });

const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);

export default Task;
