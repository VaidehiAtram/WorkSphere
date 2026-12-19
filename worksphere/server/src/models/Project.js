import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: true
    },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["planned", "active", "on_hold", "completed", "cancelled"],
      default: "planned",
      required: true
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
      required: true
    },
    startDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    taskVersion: { type: Number, default: 0, select: false },
    isActive: { type: Boolean, default: true, required: true }
  },
  { timestamps: true }
);

projectSchema.index({ isActive: 1, status: 1, priority: 1, createdAt: -1 });
projectSchema.index({ departmentId: 1, isActive: 1, status: 1 });
projectSchema.index({ teamId: 1, isActive: 1 });
projectSchema.index({ managerId: 1, isActive: 1 });
projectSchema.index({ dueDate: 1, isActive: 1 });

const Project = mongoose.models.Project || mongoose.model("Project", projectSchema);

export default Project;
