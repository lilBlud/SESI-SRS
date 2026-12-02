using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using mobile_backend.Models;
using Npgsql;

namespace mobile_backend.Data
{
    public static class DbInitializer
    {
        private static readonly System.Threading.Lock InitLock = new();

        public static void Initialize(WebApplication app)
        {
            using var scope = app.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Initialize(db);
        }

        public static void Initialize(AppDbContext db)
        {
            lock (InitLock)
            {
                InitializeCore(db);
            }
        }

        private static void InitializeCore(AppDbContext db)
        {
            EnsureDatabaseCreated(db);
            EnsureSchemaAndIndexes(db);
            if (IsAlreadyInitialized(db)) return;

            PatchLegacyTermNames(db);
            EnsurePerformanceTerms(db);
            SeedGlossaryAndQuizData(db);
        }

        private static void EnsureDatabaseCreated(AppDbContext db)
        {
            try
            {
                if (!db.GlossaryTerms.Any())
                {
                    db.Database.EnsureCreated();
                }
            }
            catch
            {
                db.Database.EnsureCreated();
            }
        }

        private static void EnsureSchemaAndIndexes(AppDbContext db)
        {
            try
            {
                if (db.Database.IsSqlServer())
                {
                    db.Database.ExecuteSqlRaw(@"
                        IF COL_LENGTH('Infographics', 'AdditionalImages') IS NULL
                        BEGIN
                            ALTER TABLE [Infographics] ADD [AdditionalImages] nvarchar(max) NULL;
                        END
                        IF COL_LENGTH('Infographics', 'Division') IS NULL
                        BEGIN
                            ALTER TABLE [Infographics] ADD [Division] nvarchar(max) NOT NULL DEFAULT '';
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Infographics_PostedAt' AND object_id = OBJECT_ID('Infographics'))
                        BEGIN
                            CREATE NONCLUSTERED INDEX [IX_Infographics_PostedAt] ON [Infographics] ([PostedAt] DESC);
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_VisitorLogs_VisitedAt' AND object_id = OBJECT_ID('VisitorLogs'))
                        BEGIN
                            CREATE NONCLUSTERED INDEX [IX_VisitorLogs_VisitedAt] ON [VisitorLogs] ([VisitedAt] DESC);
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_UserActivities_ActivityDate' AND object_id = OBJECT_ID('UserActivities'))
                        BEGIN
                            CREATE NONCLUSTERED INDEX [IX_UserActivities_ActivityDate] ON [UserActivities] ([ActivityDate] DESC);
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_UserAnswers_DateAnswered' AND object_id = OBJECT_ID('UserAnswers'))
                        BEGIN
                            CREATE NONCLUSTERED INDEX [IX_UserAnswers_DateAnswered] ON [UserAnswers] ([DateAnswered] DESC);
                        END
                        IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'StaffUsers' AND COLUMN_NAME = 'Email' AND CHARACTER_MAXIMUM_LENGTH = -1)
                        BEGIN
                            ALTER TABLE [StaffUsers] ALTER COLUMN [Email] nvarchar(256) NOT NULL;
                            ALTER TABLE [StaffUsers] ALTER COLUMN [StaffId] nvarchar(64) NOT NULL;
                            ALTER TABLE [StaffUsers] ALTER COLUMN [PreferredName] nvarchar(64) NOT NULL;
                            ALTER TABLE [StaffUsers] ALTER COLUMN [FullName] nvarchar(256) NOT NULL;
                            ALTER TABLE [StaffUsers] ALTER COLUMN [Division] nvarchar(128) NOT NULL;
                            ALTER TABLE [StaffUsers] ALTER COLUMN [Role] nvarchar(32) NOT NULL;
                        END
                        IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'QuizQuestions' AND COLUMN_NAME = 'Month' AND CHARACTER_MAXIMUM_LENGTH = -1)
                        BEGIN
                            ALTER TABLE [QuizQuestions] ALTER COLUMN [Month] nvarchar(16) NOT NULL;
                            ALTER TABLE [QuizQuestions] ALTER COLUMN [CorrectOption] nvarchar(8) NOT NULL;
                        END
                        IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'UserAnswers' AND COLUMN_NAME = 'Username' AND CHARACTER_MAXIMUM_LENGTH = -1)
                        BEGIN
                            ALTER TABLE [UserAnswers] ALTER COLUMN [Username] nvarchar(256) NOT NULL;
                            ALTER TABLE [UserAnswers] ALTER COLUMN [PreferredName] nvarchar(64) NOT NULL;
                            ALTER TABLE [UserAnswers] ALTER COLUMN [Division] nvarchar(128) NOT NULL;
                            ALTER TABLE [UserAnswers] ALTER COLUMN [Month] nvarchar(16) NOT NULL;
                        END
                        IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'UserActivities' AND COLUMN_NAME = 'Username' AND CHARACTER_MAXIMUM_LENGTH = -1)
                        BEGIN
                            ALTER TABLE [UserActivities] ALTER COLUMN [Username] nvarchar(256) NOT NULL;
                        END
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_StaffUsers_Email' AND object_id = OBJECT_ID('StaffUsers'))
                            CREATE NONCLUSTERED INDEX [IX_StaffUsers_Email] ON [StaffUsers] ([Email]);
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_StaffUsers_Email_Active' AND object_id = OBJECT_ID('StaffUsers'))
                            CREATE UNIQUE NONCLUSTERED INDEX [UX_StaffUsers_Email_Active] ON [StaffUsers] ([Email]) WHERE [Division] <> N'DELETED' AND [Email] <> N'';
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_StaffUsers_StaffId' AND object_id = OBJECT_ID('StaffUsers'))
                            CREATE NONCLUSTERED INDEX [IX_StaffUsers_StaffId] ON [StaffUsers] ([StaffId]);
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_QuizQuestions_Month' AND object_id = OBJECT_ID('QuizQuestions'))
                            CREATE NONCLUSTERED INDEX [IX_QuizQuestions_Month] ON [QuizQuestions] ([Month]);
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_UserAnswers_Month' AND object_id = OBJECT_ID('UserAnswers'))
                            CREATE NONCLUSTERED INDEX [IX_UserAnswers_Month] ON [UserAnswers] ([Month]);
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_UserAnswers_User_Month_Question' AND object_id = OBJECT_ID('UserAnswers'))
                            CREATE UNIQUE NONCLUSTERED INDEX [UX_UserAnswers_User_Month_Question] ON [UserAnswers] ([Username], [Month], [QuestionId]);
                        IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_UserActivities_Username_ActivityDate' AND object_id = OBJECT_ID('UserActivities'))
                            CREATE NONCLUSTERED INDEX [IX_UserActivities_Username_ActivityDate] ON [UserActivities] ([Username], [ActivityDate] DESC);
                    ");
                    return;
                }

                if (!db.Database.IsRelational()) return;

                if (string.Equals(db.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.OrdinalIgnoreCase))
                {
                    db.Database.ExecuteSqlRaw("ALTER TABLE \"Infographics\" ADD COLUMN IF NOT EXISTS \"AdditionalImages\" text DEFAULT '';");
                    db.Database.ExecuteSqlRaw("ALTER TABLE \"Infographics\" ADD COLUMN IF NOT EXISTS \"Division\" text DEFAULT '';");
                }

                foreach (var indexSql in new[]
                {
                    "CREATE INDEX IF NOT EXISTS \"IX_Infographics_PostedAt\" ON \"Infographics\" (\"PostedAt\" DESC);",
                    "CREATE INDEX IF NOT EXISTS \"IX_VisitorLogs_VisitedAt\" ON \"VisitorLogs\" (\"VisitedAt\" DESC);",
                    "CREATE INDEX IF NOT EXISTS \"IX_UserActivities_ActivityDate\" ON \"UserActivities\" (\"ActivityDate\" DESC);",
                    "CREATE INDEX IF NOT EXISTS \"IX_UserAnswers_DateAnswered\" ON \"UserAnswers\" (\"DateAnswered\" DESC);"
                })
                {
                    db.Database.ExecuteSqlRaw(indexSql);
                }
            }
            catch (Exception e)
            {
                Console.WriteLine("Schema/Index patch failed: " + e.Message);
            }
        }

        private static bool IsAlreadyInitialized(AppDbContext db)
        {
            try
            {
                return db.GlossaryTerms.AsNoTracking().Any()
                    && !db.GlossaryTerms.AsNoTracking().Any(t =>
                        t.Term == "SESB" || (t.Term == "EPSB" && t.FullName != "Elopura Power Sendirian Berhad"))
                    && db.GlossaryTerms.AsNoTracking()
                        .Count(t => t.Category == "Corporate Performance" && t.ChartData.Contains("\"year\":\"2022\"")) >= PerformanceChartData.Count
                    && db.GlossaryTerms.AsNoTracking().Count() >= 80
                    && db.QuizQuestions.AsNoTracking().Any();
            }
            catch
            {
                return false;
            }
        }

        private static void PatchLegacyTermNames(AppDbContext db)
        {
            try
            {
                bool patched = false;
                var epsbTerm = db.GlossaryTerms.FirstOrDefault(t => t.Term == "EPSB");
                if (epsbTerm != null && epsbTerm.FullName != "Elopura Power Sendirian Berhad")
                {
                    epsbTerm.FullName = "Elopura Power Sendirian Berhad";
                    patched = true;
                }

                var sesbTerm = db.GlossaryTerms.FirstOrDefault(t => t.Term == "SESB");
                if (sesbTerm != null)
                {
                    sesbTerm.Term = "SE";
                    sesbTerm.FullName = "Sabah Electricity";
                    patched = true;
                }
                if (patched) db.SaveChanges();
            }
            catch { }
        }

        private static void EnsurePerformanceTerms(AppDbContext db)
        {
            try
            {
                var dummyData = PerformanceChartData;
                var allTerms = db.GlossaryTerms.ToList();
                bool anyChanged = false;

                foreach (var kvp in dummyData)
                {
                    var upperKey = kvp.Key;
                    var existingTerms = allTerms
                        .Where(t => !string.IsNullOrEmpty(t.Term) && string.Equals(t.Term.Trim(), upperKey, StringComparison.OrdinalIgnoreCase))
                        .ToList();
                    Definitions.TryGetValue(upperKey, out var desc);
                    desc ??= "";
                    Units.TryGetValue(upperKey, out var unit);
                    unit ??= "in %";

                    if (existingTerms.Count == 0)
                    {
                        db.GlossaryTerms.Add(new()
                        {
                            Term = kvp.Key,
                            Description = desc,
                            Category = "Corporate Performance",
                            ChartData = kvp.Value,
                            FormulaNotations = unit
                        });
                        anyChanged = true;
                        continue;
                    }

                    foreach (var term in existingTerms)
                    {
                        if (term.Category != "Corporate Performance")
                        {
                            term.Category = "Corporate Performance";
                            anyChanged = true;
                        }
                        if (string.IsNullOrEmpty(term.ChartData) || !term.ChartData.Contains("\"year\":\"2022\""))
                        {
                            term.ChartData = kvp.Value;
                            anyChanged = true;
                        }
                        if (string.IsNullOrEmpty(term.Description) && !string.IsNullOrEmpty(desc))
                        {
                            term.Description = desc;
                            anyChanged = true;
                        }
                        if (string.IsNullOrEmpty(term.FormulaNotations) && !string.IsNullOrEmpty(unit))
                        {
                            term.FormulaNotations = unit;
                            anyChanged = true;
                        }
                    }
                }

                if (anyChanged) db.SaveChanges();
            }
            catch (Exception ex)
            {
                Console.WriteLine("DB SEED ERROR: " + ex.ToString());
            }
        }

        private static void SeedGlossaryAndQuizData(AppDbContext db)
        {
            try
            {
                SeedCoreGlossaryTerms(db);
                SeedIbrGlossaryTerms(db);
                SeedStarterQuizQuestions(db);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Database Seeding Error: {ex.Message}");
            }
        }

        private static void SeedCoreGlossaryTerms(AppDbContext db)
        {
            if (db.GlossaryTerms.Any(t => t.Category != "Corporate Performance"))
                return;

            db.GlossaryTerms.AddRange(
                        // ── IBR Framework ──
                        new() { Term = "IBR", FullName = "Incentive-Based Regulation", Description = "A regulatory framework that sets a ceiling on revenues while offering financial rewards for cost savings and penalizing poor service quality.", Formula = "Revenue = Operating Expenditure + Depreciation + (Regulated Asset Base × Weighted Average Cost of Capital) + Tax", FormulaNotations = "Revenue\nOPEX\nDepreciation\nRAB\nWACC\nTax", FormulaTermMeanings = "Revenue: The total allowed revenue.\nOPEX: Operating Expenditure.\nDepreciation: Allowance for asset depreciation.\nRAB: Regulated Asset Base.\nWACC: Weighted Average Cost of Capital.\nTax: Tax allowance.", Category = "IBR Framework" },
                        new() { Term = "RAB", FullName = "Regulated Asset Base", Description = "The total value of assets used by the utility to provide regulated services, upon which a return is allowed.", Formula = "Regulated Asset Base = Opening Regulated Asset Base + Capital Expenditure − Depreciation − Disposals", FormulaNotations = "RAB\nOpening RAB\nCAPEX\nDepreciation\nDisposals", FormulaTermMeanings = "RAB: Regulated Asset Base at year end.\nOpening RAB: Regulated Asset Base at year start.\nCAPEX: Capital Expenditure.\nDepreciation: Asset depreciation.\nDisposals: Value of disposed assets.", Category = "IBR Framework" },
                        new() { Term = "WACC", FullName = "Weighted Average Cost of Capital", Description = "The benchmark return on capital allowed by the regulator, reflecting the blended cost of debt and equity.", Formula = "Weighted Average Cost of Capital = (Equity Proportion × Cost of Equity) + (Debt Proportion × Cost of Debt × (1 − Corporate Tax Rate))", FormulaNotations = "WACC\nE/V\nRe\nD/V\nRd\nTc", FormulaTermMeanings = "WACC: Weighted Average Cost of Capital.\nE/V: Proportion of equity in the capital structure.\nRe: Cost of equity.\nD/V: Proportion of debt in the capital structure.\nRd: Cost of debt.\nTc: Corporate tax rate.", Category = "IBR Framework" },
                        new() { Term = "OPEX", FullName = "Operating Expenditure", Description = "Day-to-day operational expenses like maintenance, salaries, and administration.", Formula = "", Category = "IBR Framework" },
                        new() { Term = "CAPEX", FullName = "Capital Expenditure", Description = "Investment in new assets or upgrades to existing infrastructure within the regulated network.", Formula = "", Category = "IBR Framework" },
                        new() { Term = "ICPT", FullName = "Imbalance Cost Pass-Through", Description = "A mechanism that reviews and passes through uncontrollable fuel and generation cost variances to consumers every 6 months.", Formula = "Imbalance Cost Pass-Through = Actual Fuel Cost − Forecasted Fuel Cost", FormulaNotations = "ICPT\nActual Fuel Cost\nForecasted Fuel Cost", FormulaTermMeanings = "ICPT: Imbalance Cost Pass-Through.\nActual Fuel Cost: The real cost incurred for fuel.\nForecasted Fuel Cost: The predicted cost of fuel.", Category = "IBR Framework" },
                        new() { Term = "RP", FullName = "Regulatory Period", Description = "The fixed time frame (usually 3 years) for which tariffs and revenue caps are set under IBR.", Formula = "", Category = "IBR Framework" },
                        new() { Term = "BBM", FullName = "Building Block Model", Description = "The methodology used to calculate the total allowed revenue from individual cost components.", Formula = "Allowed Revenue = Operating Expenditure + Return on Regulated Asset Base + Depreciation + Tax", FormulaNotations = "AR\nOPEX\nReturn on RAB\nDepreciation\nTax", FormulaTermMeanings = "AR: Allowed Revenue.\nOPEX: Operating Expenditure.\nReturn on RAB: Return allowed on the Regulated Asset Base.\nDepreciation: Asset depreciation allowance.\nTax: Tax allowance.", Category = "IBR Framework" },
                        new() { Term = "MAR", FullName = "Maximum Allowable Revenue", Description = "The maximum revenue a regulated utility is allowed to earn during a regulatory period.", Formula = "Maximum Allowable Revenue = Sum of (Operating Expenditure + Depreciation + Return on Capital + Corporate Tax Allowance) over the Regulatory Period", FormulaNotations = "MAR\nOPEX\nDep\nReturn\nTax\nRP", FormulaTermMeanings = "MAR: Maximum Allowable Revenue.\nOPEX: Operating Expenditure.\nDep: Depreciation.\nReturn: Return on capital.\nTax: Corporate tax allowance.\nRP: Regulatory Period.", Category = "IBR Framework" },

                        // ── Strategy and Sustainability ──
                        new() { Term = "NGER", FullName = "National Green Energy Roadmap", Description = "Malaysia's strategic plan to transition towards green energy, targeting 70% renewable energy capacity by 2050.", Formula = "", Category = "Strategy and Sustainability" },
                        new() { Term = "SDG", FullName = "Sustainable Development Goals", Description = "17 global goals set by the United Nations for sustainable development by 2030.", Formula = "", Category = "Strategy and Sustainability" },
                        new() { Term = "Net Zero", FullName = "Net Zero Carbon Emissions", Description = "The balance between the amount of greenhouse gas produced and the amount removed from the atmosphere.", Formula = "Net Zero = Total Emissions − Carbon Offsets = 0", FormulaNotations = "Net Zero\nTotal Emissions\nCarbon Offsets", FormulaTermMeanings = "Net Zero: A state of zero net emissions.\nTotal Emissions: Overall greenhouse gases emitted.\nCarbon Offsets: Reductions or removals of emissions.", Category = "Strategy and Sustainability" },
                        new() { Term = "RE", FullName = "Renewable Energy", Description = "Energy generated from naturally replenishing sources like solar, wind, hydro, and biomass.", Formula = "Renewable Energy Percentage = (Renewable Energy Generation / Total Generation) × 100", FormulaNotations = "RE%\nRE Generation\nTotal Generation", FormulaTermMeanings = "RE%: Renewable Energy percentage.\nRE Generation: Amount of energy produced from renewable sources.\nTotal Generation: Total electricity produced.", Category = "Strategy and Sustainability" },
                        new() { Term = "CSR", FullName = "Corporate Social Responsibility", Description = "Business practices that integrate social and environmental concerns into company operations and stakeholder interactions.", Formula = "", Category = "Strategy and Sustainability" },

                        // ── Energy Market and Industry ──
                        new() { Term = "LSS", FullName = "Large Scale Solar", Description = "Utility-scale solar photovoltaic installations typically above 1 MW connected to the transmission grid.", Formula = "Capacity Factor = (Actual Output / Maximum Possible Output) × 100%", FormulaNotations = "Capacity Factor\nActual Output\nMax Possible Output", FormulaTermMeanings = "Capacity Factor: The ratio of actual energy produced to theoretical maximum.\nActual Output: Real energy generated.\nMax Possible Output: Maximum energy that could be produced running constantly.", Category = "Energy Market and Industry" },
                        new() { Term = "BESS", FullName = "Battery Energy Storage System", Description = "Systems that capture energy and store it for use at a later time, critical for solar integration and grid stability.", Formula = "Storage Efficiency = (Energy Output / Energy Input) × 100%", FormulaNotations = "Storage Efficiency\nEnergy Output\nEnergy Input", FormulaTermMeanings = "Storage Efficiency: How well the system retains energy.\nEnergy Output: Energy discharged from the battery.\nEnergy Input: Energy charged into the battery.", Category = "Energy Market and Industry" },
                        new() { Term = "FiT", FullName = "Feed-in Tariff", Description = "A policy mechanism that guarantees renewable energy producers a fixed price for electricity fed into the grid.", Formula = "", Category = "Energy Market and Industry" },
                        new() { Term = "PPA", FullName = "Power Purchase Agreement", Description = "A long-term contract between an electricity generator and a power purchaser to buy energy at pre-agreed prices.", Formula = "", Category = "Energy Market and Industry" },
                        new() { Term = "IPP", FullName = "Independent Power Producer", Description = "A private entity that generates electricity for sale to utilities and end users, not owned by the utility.", Formula = "", Category = "Energy Market and Industry" },
                        new() { Term = "T&D", FullName = "Transmission & Distribution", Description = "The network infrastructure for transporting electricity from generation plants to end consumers.", Formula = "Transmission and Distribution Losses = ((Energy In − Energy Delivered) / Energy In) × 100%", FormulaNotations = "T&D Losses\nEnergy In\nEnergy Delivered", FormulaTermMeanings = "T&D Losses: Transmission & Distribution energy losses.\nEnergy In: Total electricity entering the grid.\nEnergy Delivered: Total electricity reaching consumers.", Category = "Energy Market and Industry" },

                        // ── ESG ──
                        new() { Term = "ESG", FullName = "Environmental, Social, and Governance", Description = "A framework used to assess a company's business practices and performance on sustainability and ethical issues.", Formula = "", Category = "ESG" },
                        new() { Term = "TCFD", FullName = "Task Force on Climate-related Financial Disclosures", Description = "Framework for companies to disclose climate-related financial risks and opportunities.", Formula = "", Category = "ESG" },
                        new() { Term = "GHG", FullName = "Greenhouse Gas", Description = "Gases that trap heat in the atmosphere, contributing to global warming (CO₂, methane, etc.).", Formula = "Carbon Dioxide Equivalent = Sum of (Amount of specific Greenhouse Gas × Global Warming Potential of the gas)", FormulaNotations = "CO₂e\nGas\nGWP", FormulaTermMeanings = "CO₂e: Carbon dioxide equivalent.\nGas: Amount of a specific greenhouse gas.\nGWP: Global Warming Potential of the gas.", Category = "ESG" },
                        new() { Term = "Scope 1", FullName = "Direct GHG Emissions", Description = "Greenhouse gas emissions directly from sources owned or controlled by the company (e.g. company vehicles, generators).", Formula = "", Category = "ESG" },
                        new() { Term = "Scope 2", FullName = "Indirect GHG Emissions (Energy)", Description = "Emissions from purchased electricity, steam, heating, and cooling consumed by the company.", Formula = "Indirect Greenhouse Gas Emissions = Electricity Consumed (kWh) × Emission Factor", FormulaNotations = "Scope 2\nElectricity Consumed\nEmission Factor", FormulaTermMeanings = "Scope 2: Indirect emissions from purchased energy.\nElectricity Consumed: Amount of electricity used in kWh.\nEmission Factor: Rate of emissions per unit of electricity.", Category = "ESG" },
                        new() { Term = "GRI", FullName = "Global Reporting Initiative", Description = "An international framework for sustainability reporting, helping organizations communicate their ESG impact.", Formula = "", Category = "ESG" },

                        // ── EPSB ──
                        new() { Term = "EPSB", FullName = "Elopura Power Sendirian Berhad", Description = "The body responsible for overseeing the reliable generation, transmission, and distribution of electrical power in Sabah.", Formula = "", Category = "EPSB" },
                        new() { Term = "SAIDI", FullName = "System Average Interruption Duration Index", Description = "A key reliability indicator measuring the average duration of power outages per customer over a year.", Formula = "System Average Interruption Duration Index = Sum of Customer Interruption Durations / Total Customers Served", FormulaNotations = "SAIDI\nCustomer Interruption Durations\nTotal Customers Served", FormulaTermMeanings = "SAIDI: System Average Interruption Duration Index.\nCustomer Interruption Durations: Sum of all outage times.\nTotal Customers Served: Total number of connected customers.", Category = "EPSB" },
                        new() { Term = "SAIFI", FullName = "System Average Interruption Frequency Index", Description = "Average number of sustained interruptions per customer per year.", Formula = "System Average Interruption Frequency Index = Total Interruptions / Total Customers Served", FormulaNotations = "SAIFI\nTotal Interruptions\nTotal Customers Served", FormulaTermMeanings = "SAIFI: System Average Interruption Frequency Index.\nTotal Interruptions: Number of sustained outages.\nTotal Customers Served: Total number of connected customers.", Category = "EPSB" },
                        new() { Term = "CAIDI", FullName = "Customer Average Interruption Duration Index", Description = "The average time to restore service once an outage occurs.", Formula = "Customer Average Interruption Duration Index = System Average Interruption Duration Index / System Average Interruption Frequency Index", FormulaNotations = "CAIDI\nSAIDI\nSAIFI", FormulaTermMeanings = "CAIDI: Customer Average Interruption Duration Index.\nSAIDI: System Average Interruption Duration Index.\nSAIFI: System Average Interruption Frequency Index.", Category = "EPSB" },
                        new() { Term = "SE", FullName = "Sabah Electricity", Description = "The main utility company responsible for generation, transmission, and distribution of electricity in Sabah.", Formula = "", Category = "EPSB" },

                        // ── BDV ──
                        new() { Term = "BDV", FullName = "Breakdown Voltage", Description = "The minimum voltage at which an insulating material (e.g. transformer oil) fails and conducts electricity.", Formula = "Breakdown Voltage Test: Breakdown Voltage measured in kilovolts (IEC 60156)", FormulaNotations = "V_breakdown", FormulaTermMeanings = "V_breakdown: Breakdown voltage value in kilovolts.", Category = "BDV" },
                        new() { Term = "DGA", FullName = "Dissolved Gas Analysis", Description = "A diagnostic technique analyzing gases dissolved in transformer oil to detect developing faults.", Formula = "", Category = "BDV" },
                        new() { Term = "PPM", FullName = "Parts Per Million", Description = "A unit of measurement used to describe the concentration of substances (e.g., moisture in transformer oil).", Formula = "Parts Per Million = (Mass of solute / Mass of solution) × 1,000,000", FormulaNotations = "PPM\nMass of solute\nMass of solution", FormulaTermMeanings = "PPM: Parts per million concentration.\nMass of solute: Mass of the dissolved substance.\nMass of solution: Total mass of the mixture.", Category = "BDV" },
                        new() { Term = "TAN", FullName = "Total Acid Number", Description = "Measures acidity of transformer oil, indicating oil degradation over time.", Formula = "Total Acid Number measured in milligrams of potassium hydroxide per gram of sample", FormulaNotations = "TAN\nmg KOH/g", FormulaTermMeanings = "TAN: Total Acid Number.\nmg KOH/g: Milligrams of potassium hydroxide per gram of sample.", Category = "BDV" },

                        // ── Governance ──
                        new() { Term = "BOD", FullName = "Board of Directors", Description = "The governing body responsible for the strategic direction and oversight of the organization.", Formula = "", Category = "Governance" },
                        new() { Term = "KPI", FullName = "Key Performance Indicator", Description = "Measurable values that demonstrate how effectively the company is achieving key business objectives.", Formula = "Key Performance Indicator Achievement = (Actual Performance / Target Performance) × 100%", FormulaNotations = "KPI Achievement\nActual\nTarget", FormulaTermMeanings = "KPI Achievement: Percentage of goal met.\nActual: Realized performance value.\nTarget: Goal performance value.", Category = "Governance" },
                        new() { Term = "SOX", FullName = "Sarbanes-Oxley Act", Description = "Regulations for corporate financial transparency and accountability to protect shareholders.", Formula = "", Category = "Governance" },
                        new() { Term = "MCCG", FullName = "Malaysian Code on Corporate Governance", Description = "A set of principles and best practices to strengthen corporate governance standards in Malaysia.", Formula = "", Category = "Governance" },

                        // ── Corporate Performance ──
                        new() { Term = "ROI", FullName = "Return on Investment", Description = "A financial metric measuring the profitability of an investment relative to its cost.", Formula = "Return on Investment = ((Net Profit − Investment Cost) / Investment Cost) × 100%", FormulaNotations = "ROI\nNet Profit\nInvestment Cost", FormulaTermMeanings = "ROI: Return on Investment.\nNet Profit: Total profit after costs.\nInvestment Cost: Initial cost of the investment.", Category = "Corporate Performance" },
                        new() { Term = "EBITDA", FullName = "Earnings Before Interest, Taxes, Depreciation & Amortization", Description = "A measure of a company's overall financial performance as an alternative to net income.", Formula = "Earnings Before Interest, Taxes, Depreciation & Amortization = Revenue − Operating Expenses (excluding Depreciation and Amortization)", FormulaNotations = "EBITDA\nRevenue\nOPEX (excl. D&A)", FormulaTermMeanings = "EBITDA: Earnings Before Interest, Taxes, Depreciation & Amortization.\nRevenue: Total income.\nOPEX (excl. D&A): Operating expenses excluding depreciation and amortization.", Category = "Corporate Performance" },
                        new() { Term = "ROA", FullName = "Return on Assets", Description = "Indicates how profitable a company is relative to its total assets.", Formula = "Return on Assets = (Net Income / Total Assets) × 100%", FormulaNotations = "ROA\nNet Income\nTotal Assets", FormulaTermMeanings = "ROA: Return on Assets.\nNet Income: Total profit.\nTotal Assets: Value of all owned assets.", Category = "Corporate Performance" },
                        new() { Term = "ROE", FullName = "Return on Equity", Description = "Measures the return generated on shareholders' equity.", Formula = "Return on Equity = (Net Income / Shareholders' Equity) × 100%", FormulaNotations = "ROE\nNet Income\nShareholders' Equity", FormulaTermMeanings = "ROE: Return on Equity.\nNet Income: Total profit.\nShareholders' Equity: Net worth of the company.", Category = "Corporate Performance" },
                        new() { Term = "PAT", FullName = "Profit After Tax", Description = "The net profit of a company after all taxes have been deducted.", Formula = "Profit After Tax = Profit Before Tax − Income Tax", FormulaNotations = "PAT\nPBT\nIncome Tax", FormulaTermMeanings = "PAT: Profit After Tax.\nPBT: Profit Before Tax.\nIncome Tax: Total corporate taxes paid.", Category = "Corporate Performance" },
                        new() { Term = "Total Revenue", FullName = "Total Revenue", Description = "The total amount of income generated by the sale of goods or services related to the company's primary operations.", Formula = "", Category = "Corporate Performance" },
                        new() { Term = "EBIT", FullName = "Earnings Before Interest and Taxes", Description = "An indicator of a company's profitability, calculated as revenue minus expenses, excluding tax and interest.", Formula = "EBIT = Net Income + Interest + Taxes", FormulaNotations = "EBIT\nNet Income\nInterest\nTaxes", FormulaTermMeanings = "EBIT: Earnings Before Interest and Taxes.\nNet Income: Total profit.\nInterest: Interest expenses.\nTaxes: Corporate taxes.", Category = "Corporate Performance" },
                        new() { Term = "Asset Capitalisation", FullName = "Asset Capitalisation", Description = "The process of recognizing a cost as an asset, including Legacy, NOVA 1, NOVA 2, Land & Services.", Formula = "", Category = "Corporate Performance" },
                        new() { Term = "System Loss", FullName = "System Loss", Description = "The difference between the total energy entering the system and the total energy billed to consumers, expressed as a percentage.", Formula = "", Category = "Corporate Performance" },
                        new() { Term = "System Unit", FullName = "System Unit", Description = "A measurement metric related to system performance or power generation units outages.", Formula = "", Category = "Corporate Performance" },
                        new() { Term = "Audit Issue", FullName = "Audit Issue Closure Rate", Description = "The percentage of identified audit issues or corrective actions (CA) that have been successfully closed.", Formula = "Closure Rate = (Closed Issues / Total Issues) × 100%", FormulaNotations = "Closure Rate\nClosed Issues\nTotal Issues", FormulaTermMeanings = "Closure Rate: Percentage of resolved issues.\nClosed Issues: Number of resolved audit findings.\nTotal Issues: Total number of audit findings.", Category = "Corporate Performance" },
                        new() { Term = "LTIFR", FullName = "Lost Time Injury Frequency Rate", Description = "The number of lost time injuries occurring in a workplace per one million hours worked, serving as a key safety performance indicator.", Formula = "LTIFR = (Number of Lost Time Injuries / Total Hours Worked) × 1,000,000", FormulaNotations = "LTIFR\nLost Time Injuries\nTotal Hours", FormulaTermMeanings = "LTIFR: Lost Time Injury Frequency Rate.\nLost Time Injuries: Number of injuries causing time off work.\nTotal Hours: Total hours worked by all employees.", Category = "Corporate Performance" },

                        // ── ISO Management ──
                        new() { Term = "ISO 9001", FullName = "Quality Management System", Description = "International standard for quality management systems, ensuring consistent quality in products and services.", Formula = "", Category = "ISO Management" },
                        new() { Term = "ISO 14001", FullName = "Environmental Management System", Description = "International standard for effective environmental management systems to reduce environmental footprint.", Formula = "", Category = "ISO Management" },
                        new() { Term = "ISO 45001", FullName = "Occupational Health & Safety Management", Description = "International standard for occupational health and safety management systems to prevent work-related injuries.", Formula = "", Category = "ISO Management" },
                        new() { Term = "ISO 27001", FullName = "Information Security Management System", Description = "International standard for managing information security, including cyber security and data protection.", Formula = "", Category = "ISO Management" },
                        new() { Term = "PDCA", FullName = "Plan-Do-Check-Act", Description = "A four-step iterative management method used for continuous improvement of processes and products.", Formula = "Cycle: Plan → Do → Check → Act → Repeat", FormulaNotations = "Plan\nDo\nCheck\nAct", FormulaTermMeanings = "Plan: Establish objectives and processes.\nDo: Implement the plan.\nCheck: Evaluate the results.\nAct: Adjust and improve the process.", Category = "ISO Management" },

                        // ── SE Risk ──
                        new() { Term = "ERM", FullName = "Enterprise Risk Management", Description = "A comprehensive approach to identifying, assessing, and managing risks across the entire organization.", Formula = "Risk Score = Likelihood of Risk Occurring × Impact of Consequence", FormulaNotations = "Risk Score\nLikelihood\nImpact", FormulaTermMeanings = "Risk Score: Overall risk severity.\nLikelihood: Probability of the risk occurring.\nImpact: Severity of the consequences.", Category = "SE Risk" },
                        new() { Term = "HIRARC", FullName = "Hazard Identification, Risk Assessment & Risk Control", Description = "A systematic process to identify hazards, assess risks, and determine appropriate control measures.", Formula = "Risk Level = Extent of Severity × Likelihood of Occurrence", FormulaNotations = "Risk Level\nSeverity\nProbability", FormulaTermMeanings = "Risk Level: Calculated risk rating.\nSeverity: Extent of harm or damage.\nProbability: Likelihood of occurrence.", Category = "SE Risk" },
                        new() { Term = "BCP", FullName = "Business Continuity Plan", Description = "A plan outlining procedures and instructions an organization must follow in the face of disasters or disruptions.", Formula = "", Category = "SE Risk" },
                        new() { Term = "RTO", FullName = "Recovery Time Objective", Description = "The maximum acceptable length of time a business process can be offline after a failure or disaster.", Formula = "", Category = "SE Risk" },
                        new() { Term = "RPO", FullName = "Recovery Point Objective", Description = "The maximum acceptable amount of data loss measured in time before the disaster.", Formula = "", Category = "SE Risk" }
                    );
            db.SaveChanges();
        }

        private static void SeedIbrGlossaryTerms(AppDbContext db)
        {
            var ibrTerms = new List<GlossaryTerm> {
                    new() { Term = "Bundled", FullName = "", Description = "The tariff regime in effect during the period when the Minister approves an average tariff for SESB as a whole.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Unbundled", FullName = "", Description = "The tariff regime in effect during the period when the Minister approves an average tariff for each individual RBE.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Actual Average Tariff", FullName = "AAT", Description = "The actual revenue divided by actual units sold.", Formula = "Actual Average Tariff = Actual Revenue / Actual Units Sold", FormulaNotations = "Actual Revenue\nActual Units Sold", FormulaTermMeanings = "Actual Revenue: The total collected revenue in RM.\nActual Units Sold: The total energy consumption in kWh.", Category = "IBR Framework" },
                    new() { Term = "bREAT_t", FullName = "Bundled Required Average Tariff", Description = "The calculation of the Bundled Required Average Tariff.", Formula = "Bundled Required Average Tariff = Sum of Bundled Required Tariff + Bundled Revenue-Cap Adjustment + Price-Cap Adjustment", FormulaNotations = "P\nt\nbREAT_t\nbREQT_P\nbRCAP_t\nPCAP_t", FormulaTermMeanings = "P: Regulatory Period\nt: single year in Regulatory Period P\nbREAT_t: Bundled Required Average Tariff for year t (sen/kWh)\nbREQT_P: sum of Bundled Base Average Tariff, Tariff Support Subsidy, Fuel Subsidy and LSS Subsidy for Period P\nbRCAP_t: Bundled Revenue-Cap Adjustment in year t\nPCAP_t: Price-Cap Adjustment in year t", Category = "IBR Framework" },
                    new() { Term = "Actual Cost", FullName = "", Description = "The actual generation cost which comprises of fuel cost, LSS cost and other generation cost.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Allowance for Doubtful Debts", FullName = "", Description = "The provision for uncollectable account receivable when debtors are unable to pay their outstanding debt.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Allowed Revenue", FullName = "", Description = "The average revenues in a Regulatory Period required to recover the efficient costs of a RBE including a reasonable return on its investments.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Annual Regulatory Adjustment", FullName = "", Description = "The adjustments in any one year that comprises Revenue-Cap and Price-Cap Adjustment.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Annual Revenue Requirement", FullName = "ARR", Description = "The revenues in any one year required to recover the efficient costs of a RBE including applicable subsidies and a reasonable return.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Auditor's Regulatory Report", FullName = "", Description = "Auditors' opinion as to whether the input data and underlying calculations and assumptions are consistent with the Guidelines.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Average Generation Cost", FullName = "", Description = "The approved forecast average cost of power purchases during a Regulatory Period.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Base Average Tariff", FullName = "BASE", Description = "Bundled predetermined tariff by the Commission charged to electricity consumers.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Base Tariff Table", FullName = "", Description = "The list of individual tariffs for Regulated Services as published by the Licensee.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Commission", FullName = "Energy Commission", Description = "The Energy Commission established under Act 610.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Consumer Services", FullName = "CS", Description = "The RBE responsible for supplying and selling electricity to, and managing the interface with, final consumers.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Contracted-Out Services", FullName = "", Description = "A contract entered into by SESB with a third party to perform the Regulated Services.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Distribution Network", FullName = "", Description = "The RBE responsible for planning, investing in, maintaining, and undertaking the real-time operation and control of the electricity distribution system (below 66kV).", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Excluded Services", FullName = "", Description = "Expenditures and revenues for services provided by a RBE other than services provided under Regulated Services.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Fuel Subsidy", FullName = "", Description = "Subsidy claimable by SESB on the difference in fuel payment between subsidised and unsubsidised diesel and medium fuel oil.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Generation Base Tariff", FullName = "", Description = "Tariff that recovers the generation costs coming from PPAs, SLAs, non-SLAs and PEAs.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Government", FullName = "", Description = "Federal Government of Malaysia.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Grid System Operator", FullName = "GSO", Description = "The RBE responsible for system security, operational planning, dispatch of generating units, real-time operation and control.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "IBR", FullName = "Incentive Based Regulation", Description = "A form of regulation where regulated entities are able to earn additional profits if they out-perform relative to expected costs.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "ICPT Adjustment", FullName = "Imbalance Cost Pass-Through", Description = "Adjustment calculated at six-month intervals to pass through differences between actual fuel and other generation-specific costs.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Interim Review Adjustment", FullName = "", Description = "Any adjustments which are considered during the Regulatory Period.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "IPP", FullName = "Independent Power Producers", Description = "Private entities that own and operate power plants to generate electricity for sale.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Licensee", FullName = "", Description = "A person licensed under Section 9 of the Act 447.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "LSS", FullName = "Large Scale Solar", Description = "Large scale solar power generation facilities.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "LSS Subsidy", FullName = "", Description = "Large scale solar subsidy claimable by SESB on displaced cost and spinning reserve.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Other Income", FullName = "", Description = "Income not directly related to electricity supply but which derives from the use of assets and/or staff.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "PEA", FullName = "Power Exchange Agreement", Description = "Agreement governing the exchange of power between utility entities.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "PPA", FullName = "Power Purchase Agreement", Description = "Contract between a generator and a buyer for the sale and purchase of electricity.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Price-Cap", FullName = "", Description = "A form of regulation where the average revenue earned by SESB under a bundled tariff regime is capped.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Price-Cap Adjustment", FullName = "", Description = "An annual adjustment to ensure that SESB complies with its Price-Cap.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulated Asset Base", FullName = "RAB", Description = "The value of fixed assets invested in by a RBE and on which it is permitted to earn a return.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulated Business Entity", FullName = "RBE", Description = "An entity whose revenues, Subsidies and tariffs are regulated under these Guidelines.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulated Services", FullName = "", Description = "The services related to electricity sales which are provided by a RBE under the Base Average Tariff.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulatory Period", FullName = "RP", Description = "The period for which a Base Average Tariff and Required Average Tariff is determined.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulatory Proposal", FullName = "", Description = "SESB's proposed Required Average Tariff, Base Average Tariff and Allowed Revenue.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Regulatory Review", FullName = "", Description = "A means to determine the Required Average Tariff, Base Average Tariff and Allowed Revenue for the next Regulatory Period.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Required Average Tariff", FullName = "REAT", Description = "The maximum average revenue that a RBE may earn from tariffs charged for Regulated Services.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Required Revenue", FullName = "", Description = "The Annual Revenue Requirement used to calculate the Required Tariff.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Required Tariff", FullName = "REQT", Description = "The calculated average revenue that a RBE may earn from tariffs charged for Regulated Services, before adjustments.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Revenue-Cap", FullName = "", Description = "A form of regulation where a RBE earns its Required Revenue in each year.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Revenue-Cap Adjustment", FullName = "", Description = "An annual adjustment to ensure that a Revenue-Cap RBE complies with its Revenue-Cap.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Revenue-Cap RBE", FullName = "", Description = "An RBE regulated under a Revenue-Cap.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Revenue Requirement Model", FullName = "", Description = "The approved calculation model to calculate the required revenue for the RBEs.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "SE", FullName = "Sabah Electricity", Description = "The primary electricity utility company in Sabah.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "SESB Generation", FullName = "", Description = "SESB's wholly owned generation plants in which Single Buyer enters into SLAs or non-SLAs.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Single Buyer", FullName = "SBO", Description = "The RBE responsible for managing the procurement of electricity and related services.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Single Buyer Generation", FullName = "", Description = "The costs of the Single Buyer related to power purchases.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "SLA", FullName = "Service Level Agreement", Description = "Contract specifying the level of service expected from a service provider.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Subsidies", FullName = "", Description = "The sum of the Tariff Support Subsidy, Fuel Subsidy and LSS Subsidy.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "Transmission", FullName = "", Description = "The RBE responsible for planning, investing in, operating, and maintaining the electricity transmission network (66kV and above).", Formula = "", Category = "IBR Framework" },
                    new() { Term = "TSS", FullName = "Tariff Support Subsidy", Description = "Subsidy claimable by SESB that compensates any shortfall between Base Average Tariff and Required Average Tariff.", Formula = "", Category = "IBR Framework" },
                    new() { Term = "WACC", FullName = "Weighted Average Cost of Capital", Description = "The estimated efficient cost of financing of the Licensee, which represents its allowed reasonable return.", Formula = "", Category = "IBR Framework" }
                };

            var existingTermSet = db.GlossaryTerms
                .AsNoTracking()
                .Select(x => x.Term)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            bool addedIbr = false;
            foreach (var t in ibrTerms)
            {
                if (!existingTermSet.Contains(t.Term))
                {
                    db.GlossaryTerms.Add(t);
                    existingTermSet.Add(t.Term);
                    addedIbr = true;
                }
            }
            if (addedIbr) db.SaveChanges();
        }

        private static void SeedStarterQuizQuestions(AppDbContext db)
        {
            if (db.QuizQuestions.Any()) return;

            var seedMonth = "2026-10";
            db.QuizQuestions.AddRange(
                new QuizQuestion { Month = seedMonth, QuestionText = "What does IBR stand for?", OptionA = "Incentive-Based Regulation", OptionB = "International Business Report", OptionC = "Internal Budget Review", OptionD = "Integrated Balance Ratio", CorrectOption = "A" },
                new QuizQuestion { Month = seedMonth, QuestionText = "What is the Building Block Model (BBM) used for?", OptionA = "Managing employee schedules", OptionB = "Designing software architecture", OptionC = "Calculating total allowed revenue", OptionD = "Setting fuel prices", CorrectOption = "C" },
                new QuizQuestion { Month = seedMonth, QuestionText = "The Revenue Requirement formula is:", OptionA = "Revenue = RAB × WACC", OptionB = "Revenue = OPEX + Depreciation + (RAB × WACC) + Taxes", OptionC = "Revenue = CAPEX + OPEX", OptionD = "Revenue = SAIDI × SAIFI", CorrectOption = "B" },
                new QuizQuestion { Month = seedMonth, QuestionText = "What does WACC stand for?", OptionA = "World Average Carbon Credit", OptionB = "Weekly Asset Compliance Check", OptionC = "Wholesale Actual Cost Calculator", OptionD = "Weighted Average Cost of Capital", CorrectOption = "D" },
                new QuizQuestion { Month = seedMonth, QuestionText = "How often is ICPT typically adjusted?", OptionA = "Every month", OptionB = "Every 6 months", OptionC = "Every year", OptionD = "Every 3 years", CorrectOption = "B" },
                new QuizQuestion { Month = seedMonth, QuestionText = "What does RAB stand for?", OptionA = "Revenue Allocation Board", OptionB = "Regulated Asset Base", OptionC = "Risk Assessment Benchmark", OptionD = "Regional Authority Budget", CorrectOption = "B" },
                new QuizQuestion { Month = seedMonth, QuestionText = "What does SAIDI measure?", OptionA = "System average interruption duration", OptionB = "Standard annual investment depreciation", OptionC = "Sustainable asset impact disclosure", OptionD = "System automated incident detection", CorrectOption = "A" },
                new QuizQuestion { Month = seedMonth, QuestionText = "How long is a typical Regulatory Period (RP) under IBR?", OptionA = "1 year", OptionB = "2 years", OptionC = "3 years", OptionD = "5 years", CorrectOption = "C" },
                new QuizQuestion { Month = seedMonth, QuestionText = "What does ESG stand for?", OptionA = "Energy Supply Governance", OptionB = "Environmental, Social, Governance", OptionC = "Economic Stability Growth", OptionD = "Efficiency Standards Guide", CorrectOption = "B" },
                new QuizQuestion { Month = seedMonth, QuestionText = "How many UN Sustainable Development Goals (SDGs) are there?", OptionA = "10", OptionB = "15", OptionC = "17", OptionD = "20", CorrectOption = "C" }
            );
            db.SaveChanges();
        }

        private static string BuildMultiYearChartData(Dictionary<string, double[]> yearValues)
        {
            var months = new[] { "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };
            var list = new List<string>();
            foreach (var kv in yearValues)
            {
                var year = kv.Key;
                var vals = kv.Value;
                for (int i = 0; i < vals.Length && i < 12; i++)
                {
                    var valStr = vals[i].ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);
                    list.Add($"{{\"month\":\"{months[i]}\",\"year\":\"{year}\",\"value\":{valStr}}}");
                }
            }
            return "[" + string.Join(",", list) + "]";
        }

        private static readonly Dictionary<string, string> PerformanceChartData = new() {
                    { "TOTAL REVENUE", BuildMultiYearChartData(new() {
                        { "2022", [ 1.42, 1.44, 1.46, 1.48, 1.50, 1.52, 1.53, 1.55, 1.56, 1.58, 1.60, 1.62 ] },
                        { "2023", [ 1.55, 1.57, 1.58, 1.60, 1.62, 1.63, 1.65, 1.66, 1.68, 1.70, 1.71, 1.73 ] },
                        { "2024", [ 1.62, 1.64, 1.65, 1.67, 1.69, 1.70, 1.72, 1.73, 1.75, 1.77, 1.78, 1.80 ] },
                        { "2025", [ 1.68, 1.70, 1.71, 1.73, 1.75, 1.76, 1.78, 1.80, 1.82, 1.84, 1.85, 1.88 ] },
                        { "2026", [ 1.70, 1.75, 1.80, 1.85, 1.90, 1.91, 1.93, 1.94, 1.95, 1.96, 1.97, 1.98 ] }
                    }) },
                    { "EPSB REVENUE", BuildMultiYearChartData(new() {
                        { "2022", [ 0.82, 0.84, 0.85, 0.87, 0.88, 0.90, 0.91, 0.93, 0.94, 0.96, 0.98, 1.01 ] },
                        { "2023", [ 0.95, 0.97, 0.99, 1.01, 1.03, 1.04, 1.06, 1.08, 1.10, 1.12, 1.13, 1.15 ] },
                        { "2024", [ 1.08, 1.10, 1.12, 1.14, 1.16, 1.18, 1.20, 1.21, 1.23, 1.25, 1.27, 1.30 ] },
                        { "2025", [ 1.20, 1.22, 1.24, 1.26, 1.28, 1.30, 1.32, 1.34, 1.36, 1.38, 1.40, 1.42 ] },
                        { "2026", [ 1.32, 1.35, 1.38, 1.41, 1.44, 1.46, 1.48, 1.50, 1.52, 1.54, 1.56, 1.58 ] }
                    }) },
                    { "PAT", BuildMultiYearChartData(new() {
                        { "2022", [ 32.0, 33.5, 34.2, 35.0, 36.5, 37.0, 38.2, 39.0, 40.1, 41.0, 42.5, 43.0 ] },
                        { "2023", [ 38.0, 39.2, 40.5, 41.8, 43.0, 44.1, 45.0, 46.2, 47.0, 48.5, 49.2, 50.0 ] },
                        { "2024", [ 44.0, 45.1, 46.0, 47.5, 48.8, 49.5, 50.2, 51.5, 52.0, 53.4, 54.0, 55.2 ] },
                        { "2025", [ 47.5, 48.2, 49.5, 50.8, 52.0, 53.1, 54.5, 55.0, 56.2, 57.0, 57.8, 58.5 ] },
                        { "2026", [ 50.0, 51.5, 53.1, 55.2, 57.8, 58.0, 58.9, 59.2, 59.8, 60.5, 61.2, 62.0 ] }
                    }) },
                    { "EBIT", BuildMultiYearChartData(new() {
                        { "2022", [ 165.0, 168.0, 170.5, 172.0, 175.0, 178.5, 180.0, 182.5, 185.0, 188.0, 190.5, 192.0 ] },
                        { "2023", [ 182.0, 185.5, 188.0, 192.0, 195.5, 198.0, 201.0, 205.0, 208.5, 212.0, 215.0, 218.0 ] },
                        { "2024", [ 198.0, 202.5, 206.0, 210.0, 215.0, 218.5, 222.0, 225.5, 228.0, 232.0, 235.0, 238.5 ] },
                        { "2025", [ 212.0, 215.0, 220.0, 225.5, 230.0, 234.5, 238.0, 242.0, 246.5, 250.0, 252.5, 255.0 ] },
                        { "2026", [ 220.0, 225.5, 235.0, 240.5, 250.1, 255.0, 259.2, 262.0, 265.5, 268.0, 270.5, 272.0 ] }
                    }) },
                    { "FINANCIAL PERFORMANCE", BuildMultiYearChartData(new() {
                        { "2022", [ 78.5, 79.0, 80.2, 81.0, 82.1, 83.0, 83.5, 84.0, 85.2, 86.0, 86.5, 87.0 ] },
                        { "2023", [ 82.0, 83.1, 84.0, 85.0, 86.2, 87.0, 88.1, 88.5, 89.2, 90.0, 90.8, 91.5 ] },
                        { "2024", [ 86.0, 87.2, 88.0, 89.1, 90.0, 91.2, 92.0, 92.5, 93.1, 94.0, 94.5, 95.0 ] },
                        { "2025", [ 89.0, 90.1, 91.0, 92.2, 93.0, 94.1, 94.8, 95.2, 96.0, 96.5, 97.0, 97.5 ] },
                        { "2026", [ 92.0, 93.0, 94.2, 95.0, 96.1, 97.0, 97.8, 98.0, 98.2, 98.5, 98.8, 99.1 ] }
                    }) },
                    { "TECHNICAL PERFORMANCE", BuildMultiYearChartData(new() {
                        { "2022", [ 81.2, 81.8, 82.5, 83.0, 83.9, 84.5, 85.0, 85.8, 86.2, 87.0, 87.5, 88.0 ] },
                        { "2023", [ 84.0, 84.8, 85.5, 86.2, 87.0, 87.8, 88.5, 89.0, 89.8, 90.5, 91.0, 91.8 ] },
                        { "2024", [ 87.5, 88.2, 89.0, 89.8, 90.5, 91.2, 92.0, 92.6, 93.2, 93.8, 94.2, 94.8 ] },
                        { "2025", [ 90.0, 90.8, 91.5, 92.2, 93.0, 93.8, 94.5, 95.0, 95.6, 96.2, 96.8, 97.2 ] },
                        { "2026", [ 93.5, 94.0, 94.8, 95.5, 96.2, 97.0, 97.5, 97.9, 98.2, 98.5, 98.9, 99.3 ] }
                    }) },
                    { "SAIDI", BuildMultiYearChartData(new() {
                        { "2022", [ 345.0, 340.0, 335.5, 328.0, 322.0, 315.0, 310.5, 305.0, 298.0, 292.0, 285.5, 280.0 ] },
                        { "2023", [ 275.0, 270.2, 265.0, 258.5, 252.0, 248.0, 242.5, 238.0, 232.0, 228.5, 222.0, 218.0 ] },
                        { "2024", [ 212.0, 208.0, 202.5, 198.0, 192.0, 188.5, 184.0, 180.2, 175.5, 172.0, 168.0, 164.5 ] },
                        { "2025", [ 160.0, 156.5, 152.0, 148.5, 144.0, 140.5, 138.0, 135.2, 132.0, 129.5, 126.0, 124.0 ] },
                        { "2026", [ 135.0, 132.5, 128.0, 125.4, 122.1, 118.5, 112.2, 110.5, 108.2, 106.0, 104.5, 102.0 ] }
                    }) },
                    { "SYSTEM LOSS", BuildMultiYearChartData(new() {
                        { "2022", [ 19.8, 19.6, 19.4, 19.2, 19.0, 18.8, 18.6, 18.5, 18.4, 18.2, 18.1, 18.0 ] },
                        { "2023", [ 18.0, 17.8, 17.6, 17.5, 17.4, 17.2, 17.1, 16.9, 16.8, 16.7, 16.5, 16.4 ] },
                        { "2024", [ 16.4, 16.3, 16.1, 16.0, 15.9, 15.8, 15.6, 15.5, 15.4, 15.3, 15.2, 15.1 ] },
                        { "2025", [ 15.1, 15.0, 14.9, 14.8, 14.7, 14.6, 14.5, 14.4, 14.3, 14.2, 14.1, 14.0 ] },
                        { "2026", [ 16.5, 16.2, 16.0, 15.8, 15.2, 14.8, 14.41, 14.2, 14.0, 13.8, 13.6, 13.5 ] }
                    }) },
                    { "CAPEX", BuildMultiYearChartData(new() {
                        { "2022", [ 125.0, 128.0, 130.5, 132.0, 135.0, 138.0, 140.5, 143.0, 145.5, 148.0, 150.0, 152.5 ] },
                        { "2023", [ 145.0, 148.5, 152.0, 155.0, 158.5, 162.0, 165.0, 168.5, 170.0, 173.5, 176.0, 178.0 ] },
                        { "2024", [ 165.0, 168.0, 172.5, 175.0, 178.0, 182.5, 185.0, 188.0, 190.5, 193.0, 195.5, 198.0 ] },
                        { "2025", [ 175.0, 178.5, 182.0, 185.0, 188.5, 192.0, 195.0, 198.5, 200.0, 202.5, 204.0, 205.5 ] },
                        { "2026", [ 185.0, 190.5, 195.0, 200.1, 205.3, 206.0, 206.7, 208.0, 209.5, 210.0, 212.0, 214.5 ] }
                    }) },
                    { "OPEX", BuildMultiYearChartData(new() {
                        { "2022", [ 310.0, 312.5, 315.0, 318.0, 320.5, 322.0, 325.0, 328.0, 330.5, 332.0, 335.0, 338.5 ] },
                        { "2023", [ 335.0, 338.0, 340.5, 342.0, 345.5, 348.0, 350.0, 353.5, 356.0, 358.5, 360.0, 362.5 ] },
                        { "2024", [ 355.0, 358.5, 360.0, 363.0, 366.5, 370.0, 372.5, 375.0, 378.0, 380.5, 382.0, 385.0 ] },
                        { "2025", [ 375.0, 378.0, 380.5, 383.0, 385.5, 388.0, 390.0, 392.5, 394.0, 396.5, 398.0, 400.0 ] },
                        { "2026", [ 395.0, 398.5, 400.0, 402.1, 404.3, 405.0, 406.5, 408.0, 409.5, 410.0, 412.0, 413.5 ] }
                    }) },
                    { "ASSET CAPITALISATION", BuildMultiYearChartData(new() {
                        { "2022", [ 18, 19, 20, 21, 22, 23, 23, 24, 25, 25, 26, 27 ] },
                        { "2023", [ 22, 23, 24, 24, 25, 26, 26, 27, 28, 28, 29, 30 ] },
                        { "2024", [ 25, 26, 27, 27, 28, 29, 29, 30, 31, 31, 32, 33 ] },
                        { "2025", [ 28, 29, 30, 30, 31, 32, 32, 33, 34, 34, 35, 36 ] },
                        { "2026", [ 30, 32, 33, 34, 35, 36, 37, 37, 38, 38, 39, 40 ] }
                    }) },
                    { "SYSTEM UNIT", BuildMultiYearChartData(new() {
                        { "2022", [ 9.5, 9.0, 8.5, 8.0, 7.8, 7.5, 7.2, 7.0, 6.8, 6.5, 6.2, 6.0 ] },
                        { "2023", [ 6.8, 6.5, 6.2, 6.0, 5.8, 5.5, 5.2, 5.0, 4.8, 4.6, 4.4, 4.2 ] },
                        { "2024", [ 5.0, 4.8, 4.5, 4.2, 4.0, 3.8, 3.6, 3.5, 3.4, 3.2, 3.0, 2.8 ] },
                        { "2025", [ 3.8, 3.5, 3.2, 3.0, 2.8, 2.5, 2.4, 2.2, 2.0, 1.8, 1.6, 1.5 ] },
                        { "2026", [ 3.5, 3.0, 2.5, 2.0, 1.5, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 ] }
                    }) },
                    { "AUDIT ISSUE", BuildMultiYearChartData(new() {
                        { "2022", [ 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30 ] },
                        { "2023", [ 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35 ] },
                        { "2024", [ 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 38, 39 ] },
                        { "2025", [ 34, 35, 35, 36, 37, 38, 38, 39, 40, 40, 41, 41 ] },
                        { "2026", [ 38, 38.5, 39, 40, 40.5, 41, 42, 42.5, 43, 43.5, 44, 45 ] }
                    }) },
                    { "SAFETY", BuildMultiYearChartData(new() {
                        { "2022", [ 2.35, 2.30, 2.25, 2.20, 2.18, 2.12, 2.08, 2.05, 2.00, 1.95, 1.90, 1.85 ] },
                        { "2023", [ 1.90, 1.88, 1.85, 1.80, 1.76, 1.72, 1.68, 1.65, 1.60, 1.58, 1.55, 1.50 ] },
                        { "2024", [ 1.60, 1.58, 1.55, 1.52, 1.48, 1.45, 1.42, 1.40, 1.36, 1.34, 1.30, 1.28 ] },
                        { "2025", [ 1.40, 1.38, 1.35, 1.32, 1.30, 1.28, 1.25, 1.22, 1.20, 1.18, 1.16, 1.14 ] },
                        { "2026", [ 1.45, 1.40, 1.35, 1.30, 1.25, 1.20, 1.15, 1.12, 1.10, 1.08, 1.05, 1.02 ] }
                    }) }
                };

        private static readonly Dictionary<string, string> Definitions = new() {
                    { "TOTAL REVENUE", "Total income generated from the sale of electricity and related services before any expenses are deducted." },
                    { "EPSB REVENUE", "Revenue generated specifically by Elopura Power Sendirian Berhad from regulated generation, transmission, and supply operations." },
                    { "PAT", "Profit After Tax. The net profit earned by the company after deducting all expenses, interest, and taxes." },
                    { "EBIT", "Earnings Before Interest and Taxes. A measure of the company's profitability from core operations." },
                    { "FINANCIAL PERFORMANCE", "Overall financial composite rating measuring profitability, cost containment, and revenue target attainment." },
                    { "TECHNICAL PERFORMANCE", "Overall technical operational index assessing grid stability, generation availability, and distribution efficiency." },
                    { "SAIDI", "System Average Interruption Duration Index. Measures the average duration of power outages per customer." },
                    { "SYSTEM LOSS", "The percentage of electricity lost during transmission and distribution before reaching the end consumers." },
                    { "CAPEX", "Capital Expenditure. Investment in new assets, network upgrades, or infrastructure expansions." },
                    { "OPEX", "Operating Expenditure. Day-to-day operational expenses, including maintenance, salaries, and administration." },
                    { "ASSET CAPITALISATION", "The percentage of capital expenditures that have been officially capitalized as assets on the balance sheet." },
                    { "SYSTEM UNIT", "Measures the operational efficiency and total outage minutes at the generation level." },
                    { "AUDIT ISSUE", "The closure rate of identified internal and external audit issues and compliance findings." },
                    { "SAFETY", "Lost Time Injury Frequency Rate (LTIFR). The number of lost time injuries occurring per 1 million hours worked." }
                };

        // Move required metrics into Corporate Performance and inject dummy data
        private static readonly Dictionary<string, string> Units = new() {
                    { "TOTAL REVENUE", "in RM bil" },
                    { "EPSB REVENUE", "in RM bil" },
                    { "PAT", "in RM mil" },
                    { "EBIT", "in RM mil" },
                    { "FINANCIAL PERFORMANCE", "in %" },
                    { "TECHNICAL PERFORMANCE", "in %" },
                    { "SAIDI", "in mins" },
                    { "SYSTEM LOSS", "in %" },
                    { "CAPEX", "in RM mil" },
                    { "OPEX", "in RM mil" },
                    { "ASSET CAPITALISATION", "in %" },
                    { "SYSTEM UNIT", "in mins" },
                    { "AUDIT ISSUE", "in %" },
                    { "SAFETY", "in LTIFR" }
        };
    }
}
