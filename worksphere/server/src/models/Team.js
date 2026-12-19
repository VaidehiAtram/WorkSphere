import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    normalizedName: {
      type: String,
      required: true,
      select: false
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: true
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    memberIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User"
        }
      ],
      default: []
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true
    },
    projectVersion: {
      type: Number,
      default: 0,
      select: false
    },
    taskVersion: {
      type: Number,
      default: 0,
      select: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

teamSchema.pre("validate", function normalizeTeamName() {
  if (typeof this.name === "string") {
    this.normalizedName = this.name.trim().toLocaleLowerCase("en");
  }
});

teamSchema.index(
  { departmentId: 1, normalizedName: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true }
  }
);
teamSchema.index({ departmentId: 1, isActive: 1 });
teamSchema.index({ managerId: 1, isActive: 1 });
teamSchema.index({ memberIds: 1, isActive: 1 });

const Team = mongoose.models.Team || mongoose.model("Team", teamSchema);

export default Team;
