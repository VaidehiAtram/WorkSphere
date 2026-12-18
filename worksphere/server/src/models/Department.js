import mongoose from "mongoose";

const departmentSchema = new mongoose.Schema(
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
    isActive: {
      type: Boolean,
      default: true,
      required: true
    },
    organizationVersion: {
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

departmentSchema.pre("validate", function normalizeDepartmentName() {
  if (typeof this.name === "string") {
    this.normalizedName = this.name.trim().toLocaleLowerCase("en");
  }
});

departmentSchema.index({ normalizedName: 1 }, { unique: true });

const Department =
  mongoose.models.Department || mongoose.model("Department", departmentSchema);

export default Department;
